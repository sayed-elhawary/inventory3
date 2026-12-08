const express = require('express');
const router = express.Router();
const transactional = require('../middleware/transaction');
const PosSession = require('../models/PosSession');
const Invoice = require('../models/Invoice');
const { protect, tenantFilter, getCompanyId, authorizePermission } = require('../middleware/auth');

router.use(protect);
router.use(authorizePermission);

const ensureTenant = (req, res) => {
  if (req.user.role === 'superadmin') {
    res.status(403).json({ message: 'المشرف العام يدير الشركات فقط' });
    return false;
  }
  if (!getCompanyId(req)) {
    res.status(403).json({ message: 'لا توجد شركة مرتبطة بحسابك' });
    return false;
  }
  return true;
};

/**
 * حساب ملخص الجلسة بدقة:
 * - totalSales     = (مبيعات البيع) - (قيمة مرتجعات البيع الكاملة)
 * - totalCashSales = (المدفوع كاش في المبيعات) - (المسترد نقداً في المرتجعات)
 * - currentCash    = openingCash + totalCashSales
 *
 * الأولوية للفواتير المرتبطة بـ posSession (الطريقة الجديدة).
 * Fallback بالتاريخ للفواتير القديمة غير المرتبطة.
 */
async function computeSessionTotals(session, companyId) {
  const sessionId = session._id;
  const company = companyId || session.company;
  const openedAt = session.openedAt;

  // الفواتير المرتبطة بالجلسة (الطريقة الدقيقة)
  const linkedSales = await Invoice.find({
    company,
    posSession: sessionId,
    type: 'sale',
    isReturn: { $ne: true },
  }).select('total paidAmount').lean();

  const linkedReturns = await Invoice.find({
    company,
    posSession: sessionId,
    type: 'sale',
    isReturn: true,
  }).select('total refundAmount').lean();

  // Fallback: فواتير قديمة مش مرتبطة بأي جلسة ووقعت بعد openedAt
  const unlinkedSales = await Invoice.find({
    company,
    posSession: null,
    type: 'sale',
    isReturn: { $ne: true },
    createdAt: { $gte: openedAt },
  }).select('total paidAmount').lean();

  const unlinkedReturns = await Invoice.find({
    company,
    posSession: null,
    type: 'sale',
    isReturn: true,
    createdAt: { $gte: openedAt },
  }).select('total refundAmount').lean();

  const sales = [...linkedSales, ...unlinkedSales];
  const returns = [...linkedReturns, ...unlinkedReturns];

  const grossSales = sales.reduce((sum, inv) => sum + (inv.total || 0), 0);
  const returnsTotal = returns.reduce((sum, inv) => sum + (inv.total || 0), 0);
  const cashSales = sales.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0);
  const cashRefunds = returns.reduce((sum, inv) => sum + (inv.refundAmount || 0), 0);

  return {
    totalSales: grossSales - returnsTotal,          // صافي المبيعات
    totalCashSales: cashSales - cashRefunds,        // صافي النقدية الداخلة
    totalRefunds: cashRefunds,                      // إجمالي المسترد نقداً
    totalReturnsValue: returnsTotal,                // إجمالي قيمة المرتجعات
    salesCount: sales.length,
    returnsCount: returns.length,
    invoicesCount: sales.length + returns.length,
  };
}

async function enrichSession(session, companyId) {
  if (!session) return null;
  const obj = session.toObject ? session.toObject() : { ...session };

  if (obj.status === 'open') {
    const totals = await computeSessionTotals(session, companyId);
    obj.totalSales = totals.totalSales;
    obj.totalCashSales = totals.totalCashSales;
    obj.totalRefunds = totals.totalRefunds;
    obj.totalReturnsValue = totals.totalReturnsValue;
    obj.salesCount = totals.invoicesCount;
    obj.currentCash = Number(((obj.openingCash || 0) + totals.totalCashSales).toFixed(2));
    obj.expectedCash = obj.currentCash;
  } else {
    obj.currentCash = obj.closingCash ?? obj.expectedCash ?? 0;
    obj.totalRefunds = obj.totalRefunds || 0;
    obj.totalReturnsValue = obj.totalReturnsValue || 0;
  }
  return obj;
}

router.get('/current', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const session = await PosSession.findOne({ status: 'open', ...tenantFilter(req) })
      .populate('openedBy', 'username name');
    res.json(await enrichSession(session, getCompanyId(req)));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post('/open', transactional(async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const existing = await PosSession.findOne({ status: 'open', ...tenantFilter(req) });
    if (existing) {
      return res.status(400).json({ message: 'يوجد جلسة مفتوحة بالفعل: ' + existing.serialNumber });
    }
    const openingCash = req.body.openingCash === undefined || req.body.openingCash === '' ? 0 : Number(req.body.openingCash);
    if (!Number.isFinite(openingCash) || openingCash < 0) return res.status(400).json({ message: 'النقدية الافتتاحية غير صحيحة' });
    const session = await PosSession.create({
      company: getCompanyId(req),
      openedBy: req.user._id,
      openingCash,
      notes: req.body.notes || '',
    });
    const populated = await PosSession.findById(session._id).populate('openedBy', 'username name');
    res.status(201).json(await enrichSession(populated, getCompanyId(req)));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}));

router.post('/:id/close', transactional(async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const session = await PosSession.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!session || session.status !== 'open') {
      return res.status(400).json({ message: 'الجلسة غير مفتوحة' });
    }

    const totals = await computeSessionTotals(session, getCompanyId(req));

    const closingCash = req.body.closingCash === undefined || req.body.closingCash === '' ? NaN : Number(req.body.closingCash);
    if (!Number.isFinite(closingCash) || closingCash < 0) return res.status(400).json({ message: 'النقدية الفعلية غير صحيحة' });
    const expectedCash = (session.openingCash || 0) + totals.totalCashSales;
    const difference = closingCash - expectedCash;

    session.status = 'closed';
    session.closedBy = req.user._id;
    session.closedAt = new Date();
    session.closingCash = closingCash;
    session.expectedCash = Number(expectedCash.toFixed(2));
    session.difference = Number(difference.toFixed(2));
    session.totalSales = Number(totals.totalSales.toFixed(2));
    session.totalCashSales = Number(totals.totalCashSales.toFixed(2));
    session.salesCount = totals.invoicesCount;
    session.notes = (session.notes || '') + (req.body.notes ? ' | ' + req.body.notes : '');
    await session.save();

    const populated = await PosSession.findById(session._id)
      .populate('openedBy', 'username name')
      .populate('closedBy', 'username name');
    res.json(await enrichSession(populated, getCompanyId(req)));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}));

router.get('/sessions', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const { from, to } = req.query;
    const filter = { ...tenantFilter(req) };
    if (from || to) {
      filter.openedAt = {};
      if (from) {
        const d = new Date(from);
        d.setHours(0, 0, 0, 0);
        filter.openedAt.$gte = d;
      }
      if (to) {
        const d = new Date(to);
        d.setHours(23, 59, 59, 999);
        filter.openedAt.$lte = d;
      }
    }
    const sessions = await PosSession.find(filter)
      .populate('openedBy', 'username name')
      .populate('closedBy', 'username name')
      .sort({ openedAt: -1 })
      .limit(100);
    res.json(sessions);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});


// Get one session with live-computed totals (works for open & closed)
router.get('/sessions/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const session = await PosSession.findOne({ _id: req.params.id, ...tenantFilter(req) })
      .populate('openedBy', 'username name')
      .populate('closedBy', 'username name');
    if (!session) return res.status(404).json({ message: 'الجلسة غير موجودة' });

    const obj = session.toObject();
    const totals = await computeSessionTotals(session, getCompanyId(req));

    // For closed sessions: keep stored values (they represent the moment of closing)
    // but also expose live totals under different keys for reconciliation
    obj.totalSales = session.totalSales || totals.totalSales;
    obj.totalCashSales = session.totalCashSales || totals.totalCashSales;
    obj.totalRefunds = totals.totalRefunds;
    obj.totalReturnsValue = totals.totalReturnsValue;
    obj.salesCount = session.salesCount || totals.invoicesCount;
    obj.liveTotals = totals;

    res.json(obj);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});
module.exports = router;
