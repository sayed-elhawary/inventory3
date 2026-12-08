const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const Invoice = require('../models/Invoice');
const Product = require('../models/Product');
const Client = require('../models/Client');
const Supplier = require('../models/Supplier');
const Transaction = require('../models/Transaction');
const PosSession = require('../models/PosSession');
const { protect, tenantFilter, getCompanyId, authorizePermission } = require('../middleware/auth');
const StockMovement = require('../models/StockMovement');
const Warehouse = require('../models/Warehouse');
const optionalNumber = (value, fallback = 0) => value === undefined || value === null || value === '' ? fallback : Number(value);
const transactional = require('../middleware/transaction');

async function defaultWarehouse(req) {
  let w = req.body.warehouseId ? await Warehouse.findOne({ _id:req.body.warehouseId, company:getCompanyId(req), isActive:true }) : null;
  if (req.body.warehouseId && !w) throw new Error('المخزن المحدد غير موجود أو غير نشط');
  // مرتجع البيع يعود تلقائياً إلى نفس مخزن فاتورة البيع الأصلية.
  if (!w && req.body.originalInvoiceId) {
    const original = await Invoice.findOne({ _id:req.body.originalInvoiceId, company:getCompanyId(req) }).select('warehouse');
    if (original?.warehouse) w = await Warehouse.findOne({ _id:original.warehouse, company:getCompanyId(req) });
  }
  if (!w) w = await Warehouse.findOne({ company:getCompanyId(req), isDefault:true, isActive:true });
  if (!w) w = await Warehouse.create({ company:getCompanyId(req), name:'المخزن الرئيسي', code:'MAIN', isDefault:true, createdBy:req.user._id });
  return w;
}
async function applyWarehouseBalance(req, product, type, quantity) {
  const warehouse = await defaultWarehouse(req);
  product.warehouseBalances = product.warehouseBalances || [];
  const delta = ['sale','purchase_return'].includes(type) ? -Math.abs(Number(quantity)) : Math.abs(Number(quantity));
  let row = product.warehouseBalances.find(x => String(x.warehouse) === String(warehouse._id));
  if (!row) { const legacyEmpty = product.warehouseBalances.length === 0; product.warehouseBalances.push({ warehouse:warehouse._id, quantity:legacyEmpty && warehouse.isDefault ? Math.max(0, Number(product.currentBalance||0)-delta) : 0 }); row=product.warehouseBalances.find(x=>String(x.warehouse)===String(warehouse._id)); }
  row.quantity = Number((Number(row.quantity || 0) + delta).toFixed(6));
  if (row.quantity < -1e-8) throw new Error(`رصيد المخزن ${warehouse.name} غير كافٍ للصنف ${product.name}`);
  await product.save();
  return { warehouse, balance:row.quantity };
}
async function logStockMove(req, product, type, quantity, reference, userId, note) {
  try {
    const stock = await applyWarehouseBalance(req, product, type, quantity);
    await StockMovement.create({
      company: getCompanyId(req), warehouse:stock.warehouse._id,
      product: product._id,
      productName: product.name,
      productSerial: product.serialNumber,
      type,
      quantity,
      balanceAfter: stock.balance,
      reference: reference || '',
      note: note || '',
      createdBy: userId,
    });
  } catch (e) {
    console.error('Stock movement log error:', e.message);
    throw e;
  }
}

async function getOpenPosSession(req) {
  try {
    return await PosSession.findOne({ status: 'open', ...tenantFilter(req) }).select('_id openedAt openingCash');
  } catch {
    return null;
  }
}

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

router.use((req, res, next) => {
  if (!ensureTenant(req, res)) return;
  next();
});

// Search / list invoices
router.get('/', async (req, res) => {
  try {
    const { type, q } = req.query;
    const filter = {};
    if (type) filter.type = type;

    Object.assign(filter, tenantFilter(req));
    let invoices = await Invoice.find(filter)
      .populate('supplier', 'name serialNumber')
      .populate('client', 'name serialNumber phone')
      .populate('createdBy', 'username name')
      .sort({ createdAt: -1 })
      .limit(200);

    if (q && q.trim()) {
      const term = q.trim().toLowerCase();
      invoices = invoices.filter((inv) => {
        const inSerial = inv.serialNumber?.toLowerCase().includes(term);
        const inCustomer = inv.customerName?.toLowerCase().includes(term);
        const inClient = inv.client?.name?.toLowerCase().includes(term);
        const inSupplier = inv.supplier?.name?.toLowerCase().includes(term);
        const inItems = inv.items?.some(
          (it) =>
            it.productName?.toLowerCase().includes(term) ||
            it.barcode?.toLowerCase().includes(term) ||
            it.productSerial?.toLowerCase().includes(term)
        );
        return inSerial || inCustomer || inClient || inSupplier || inItems;
      });
    }

    res.json(invoices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Stats for accounts page (legacy)
router.get('/stats', async (req, res) => {
  try {
    const purchases = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'purchase', isReturn: { $ne: true } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
        },
      },
    ]);

    const sales = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', isReturn: { $ne: true } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          discount: { $sum: '$discount' },
        },
      },
    ]);

    const cashSales = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', isReturn: { $ne: true }, client: null } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          discount: { $sum: '$discount' },
        },
      },
    ]);

    const creditSales = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', isReturn: { $ne: true }, client: { $ne: null } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          discount: { $sum: '$discount' },
        },
      },
    ]);

    const profitAgg = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', isReturn: { $ne: true } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$items.total' },
          cogs: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPrice', 0] }] } },
        },
      },
    ]);

    const cashProfitAgg = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', isReturn: { $ne: true }, client: null } },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$items.total' },
          cogs: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPrice', 0] }] } },
        },
      },
    ]);

    const creditProfitAgg = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', isReturn: { $ne: true }, client: { $ne: null } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$items.total' },
          cogs: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPrice', 0] }] } },
        },
      },
    ]);

    const clientsDebt = await Client.aggregate([
      { $match: tenantFilter(req) },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);
    const suppliersDebt = await Supplier.aggregate([
      { $match: tenantFilter(req) },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);

    const zeroStock = await Product.countDocuments({ ...tenantFilter(req), currentBalance: { $lte: 0 } });
    const lowStock = await Product.countDocuments({ ...tenantFilter(req), currentBalance: { $gt: 0, $lte: 5 } });

    const salesData = sales[0] || { count: 0, total: 0, paid: 0, remaining: 0, discount: 0 };
    const cashData = cashSales[0] || { count: 0, total: 0, paid: 0, remaining: 0, discount: 0 };
    const creditData = creditSales[0] || { count: 0, total: 0, paid: 0, remaining: 0, discount: 0 };
    const profitData = profitAgg[0] || { revenue: 0, cogs: 0 };
    const cashProfitData = cashProfitAgg[0] || { revenue: 0, cogs: 0 };
    const creditProfitData = creditProfitAgg[0] || { revenue: 0, cogs: 0 };

    const totalDiscount = salesData.discount || 0;
    const grossProfit = (profitData.revenue || 0) - (profitData.cogs || 0) - totalDiscount;
    const cashGrossProfit = (cashProfitData.revenue || 0) - (cashProfitData.cogs || 0) - (cashData.discount || 0);
    const creditGrossProfit = (creditProfitData.revenue || 0) - (creditProfitData.cogs || 0) - (creditData.discount || 0);

    res.json({
      purchases: purchases[0] || { count: 0, total: 0, paid: 0, remaining: 0 },
      sales: salesData,
      cashSales: cashData,
      creditSales: creditData,
      clientsDebt: clientsDebt[0]?.total || 0,
      suppliersDebt: suppliersDebt[0]?.total || 0,
      profit: {
        gross: grossProfit,
        cash: cashGrossProfit,
        credit: creditGrossProfit,
        cogs: profitData.cogs || 0,
        revenue: profitData.revenue || 0,
      },
      indicators: {
        zeroStock,
        lowStock,
        collectionRate: salesData.total > 0 ? Math.round((salesData.paid / salesData.total) * 100) : 0,
        creditRatio: salesData.total > 0 ? Math.round((creditData.total / salesData.total) * 100) : 0,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ============================================================
//  GET /invoices/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD
//  ⚠️ قبل /:id
// ============================================================
router.get('/analytics', async (req, res) => {
  try {
    const companyFilter = tenantFilter(req);
    const { from, to } = req.query;

    const dateFilter = {};
    if (from || to) {
      dateFilter.createdAt = {};
      if (from) {
        const d = new Date(from);
        if (isNaN(d.getTime())) return res.status(400).json({ message: 'تاريخ البداية غير صالح' });
        d.setHours(0, 0, 0, 0);
        dateFilter.createdAt.$gte = d;
      }
      if (to) {
        const d = new Date(to);
        if (isNaN(d.getTime())) return res.status(400).json({ message: 'تاريخ النهاية غير صالح' });
        d.setHours(23, 59, 59, 999);
        dateFilter.createdAt.$lte = d;
      }
    }

    const baseMatch = { ...companyFilter, ...dateFilter };
    const notReturn = { isReturn: { $ne: true } };

    const invoiceAgg = async (type, extra = {}) => {
      const agg = await Invoice.aggregate([
        { $match: { ...baseMatch, type, ...notReturn, ...extra } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            subtotal: { $sum: { $subtract: ['$total', { $ifNull: ['$discount', 0] }] } },
            total: { $sum: '$total' },
            paid: { $sum: '$paidAmount' },
            remaining: { $sum: '$remainingAmount' },
            discount: { $sum: { $ifNull: ['$discount', 0] } },
          },
        },
      ]);
      return agg[0] || { count: 0, subtotal: 0, total: 0, paid: 0, remaining: 0, discount: 0 };
    };

    const purchases = await invoiceAgg('purchase');
    const sales = await invoiceAgg('sale');
    const cashSales = await invoiceAgg('sale', { client: null });
    const creditSales = await invoiceAgg('sale', { client: { $ne: null } });

    const returnsAgg = async (type) => {
      const agg = await Invoice.aggregate([
        { $match: { ...baseMatch, type, isReturn: true } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            total: { $sum: '$total' },
            refundAmount: { $sum: { $ifNull: ['$refundAmount', 0] } },
          },
        },
      ]);
      return agg[0] || { count: 0, total: 0, refundAmount: 0 };
    };
    const purchaseReturns = await returnsAgg('purchase');
    const saleReturns = await returnsAgg('sale');

    const profitAgg = async (extra = {}) => {
      const agg = await Invoice.aggregate([
        { $match: { ...baseMatch, type: 'sale', ...notReturn, ...extra } },
        { $unwind: '$items' },
        {
          $group: {
            _id: null,
            revenue: { $sum: '$items.total' },
            cogs: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPrice', 0] }] } },
          },
        },
      ]);
      return agg[0] || { revenue: 0, cogs: 0 };
    };
    const profitAll = await profitAgg();
    const profitCash = await profitAgg({ client: null });
    const profitCredit = await profitAgg({ client: { $ne: null } });

    const totalDiscount = sales.discount || 0;
    const grossProfit = (profitAll.revenue || 0) - (profitAll.cogs || 0) - totalDiscount;
    const cashGrossProfit = (profitCash.revenue || 0) - (profitCash.cogs || 0) - (cashSales.discount || 0);
    const creditGrossProfit = (profitCredit.revenue || 0) - (profitCredit.cogs || 0) - (creditSales.discount || 0);

    const dailyAgg = await Invoice.aggregate([
      { $match: { ...baseMatch, ...notReturn } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            type: '$type',
          },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]);

    const dailyMap = {};
    dailyAgg.forEach((r) => {
      const d = r._id.date;
      if (!dailyMap[d]) dailyMap[d] = { date: d, sales: { total: 0, paid: 0, count: 0 }, purchases: { total: 0, paid: 0, count: 0 } };
      const t = r._id.type === 'sale' ? 'sales' : 'purchases';
      dailyMap[d][t] = { total: r.total, paid: r.paid, count: r.count };
    });
    const daily = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

    const stockAgg = await Product.aggregate([
      { $match: companyFilter },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          totalQty: { $sum: '$currentBalance' },
          openingQty: { $sum: '$openingBalance' },
          purchaseValue: { $sum: { $multiply: ['$currentBalance', '$purchasePrice'] } },
          sellingValue: { $sum: { $multiply: ['$currentBalance', '$sellingPrice'] } },
          openingPurchaseValue: { $sum: { $multiply: ['$openingBalance', '$purchasePrice'] } },
        },
      },
    ]);
    const stock = stockAgg[0] || {
      totalProducts: 0, totalQty: 0, openingQty: 0,
      purchaseValue: 0, sellingValue: 0, openingPurchaseValue: 0,
    };
    const zeroStock = await Product.countDocuments({ ...companyFilter, currentBalance: { $lte: 0 } });
    const lowStock = await Product.countDocuments({ ...companyFilter, currentBalance: { $gt: 0, $lte: 5 } });

    const clientsDebtAgg = await Client.aggregate([
      { $match: companyFilter },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);
    const suppliersDebtAgg = await Supplier.aggregate([
      { $match: companyFilter },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);

    const openingStockValue = stock.openingPurchaseValue || 0;
    const clientsOpeningAgg = await Client.aggregate([
      { $match: companyFilter },
      { $group: { _id: null, total: { $sum: { $ifNull: ['$openingBalance', 0] } } } },
    ]);
    const suppliersOpeningAgg = await Supplier.aggregate([
      { $match: companyFilter },
      { $group: { _id: null, total: { $sum: { $ifNull: ['$openingBalance', 0] } } } },
    ]);

    res.json({
      period: { from: from || null, to: to || null },
      summary: {
        purchases: {
          count: purchases.count,
          subtotal: purchases.subtotal,
          discount: purchases.discount,
          total: purchases.total,
          paid: purchases.paid,
          remaining: purchases.remaining,
        },
        sales: {
          count: sales.count,
          subtotal: sales.subtotal,
          discount: sales.discount,
          total: sales.total,
          paid: sales.paid,
          remaining: sales.remaining,
        },
        cashSales: {
          count: cashSales.count,
          total: cashSales.total,
          paid: cashSales.paid,
          discount: cashSales.discount,
          remaining: cashSales.remaining,
        },
        creditSales: {
          count: creditSales.count,
          total: creditSales.total,
          paid: creditSales.paid,
          discount: creditSales.discount,
          remaining: creditSales.remaining,
        },
        purchaseReturns: {
          count: purchaseReturns.count,
          total: purchaseReturns.total,
          refundAmount: purchaseReturns.refundAmount,
        },
        saleReturns: {
          count: saleReturns.count,
          total: saleReturns.total,
          refundAmount: saleReturns.refundAmount,
        },
        netSales: (sales.total || 0) - (saleReturns.total || 0),
        netPurchases: (purchases.total || 0) - (purchaseReturns.total || 0),
      },
      profit: {
        gross: grossProfit,
        cash: cashGrossProfit,
        credit: creditGrossProfit,
        cogs: profitAll.cogs || 0,
        revenue: profitAll.revenue || 0,
        cashRevenue: profitCash.revenue || 0,
        creditRevenue: profitCredit.revenue || 0,
        cashCogs: profitCash.cogs || 0,
        creditCogs: profitCredit.cogs || 0,
      },
      stock: {
        totalProducts: stock.totalProducts || 0,
        totalQty: stock.totalQty || 0,
        openingQty: stock.openingQty || 0,
        purchaseValue: stock.purchaseValue || 0,
        sellingValue: stock.sellingValue || 0,
        potentialProfit: (stock.sellingValue || 0) - (stock.purchaseValue || 0),
        zeroStock,
        lowStock,
      },
      openings: {
        stockValue: openingStockValue,
        clientsBalance: clientsOpeningAgg[0]?.total || 0,
        suppliersBalance: suppliersOpeningAgg[0]?.total || 0,
      },
      debts: {
        clients: clientsDebtAgg[0]?.total || 0,
        suppliers: suppliersDebtAgg[0]?.total || 0,
      },
      daily,
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ message: error.message });
  }
});

// ============================================================
//  GET /invoices/sale/returnable
//  فواتير البيع القابلة للإرجاع (فيها أصناف لسه فيها كمية متاحة)
//  ⚠️ قبل /:id
// ============================================================
router.get('/sale/returnable', async (req, res) => {
  try {
    const companyFilter = tenantFilter(req);
    const { from, to, q } = req.query;

    const dateFilter = {};
    if (from || to) {
      dateFilter.createdAt = {};
      if (from) {
        const d = new Date(from);
        if (isNaN(d.getTime())) return res.status(400).json({ message: 'تاريخ البداية غير صالح' });
        d.setHours(0, 0, 0, 0);
        dateFilter.createdAt.$gte = d;
      }
      if (to) {
        const d = new Date(to);
        if (isNaN(d.getTime())) return res.status(400).json({ message: 'تاريخ النهاية غير صالح' });
        d.setHours(23, 59, 59, 999);
        dateFilter.createdAt.$lte = d;
      }
    }

    const invoices = await Invoice.find({
      ...companyFilter,
      ...dateFilter,
      type: 'sale',
      isReturn: { $ne: true },
    })
      .populate('client', 'name serialNumber phone')
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();

    const invoiceIds = invoices.map((i) => i._id);
    const returns = invoiceIds.length
      ? await Invoice.find({
          ...companyFilter,
          type: 'sale',
          isReturn: true,
          originalInvoice: { $in: invoiceIds },
        })
          .select('originalInvoice items')
          .lean()
      : [];

    const returnedMap = {};
    for (const r of returns) {
      if (!r.originalInvoice) continue;
      for (const it of r.items || []) {
        const key = `${r.originalInvoice}|${it.product}`;
        returnedMap[key] = (returnedMap[key] || 0) + Number(it.quantity || 0);
      }
    }

    const result = invoices.map((inv) => {
      const returnableItems = (inv.items || [])
        .map((it) => {
          const key = `${inv._id}|${it.product}`;
          const returnedQty = returnedMap[key] || 0;
          const remainingQty = Number(it.quantity || 0) - returnedQty;
          return { ...it, returnedQty, remainingQty };
        })
        .filter((it) => it.remainingQty > 1e-6);

      return {
        _id: inv._id,
        serialNumber: inv.serialNumber,
        createdAt: inv.createdAt,
        client: inv.client || null,
        customerName: inv.customerName || 'عميل نقدي',
        subtotal: inv.subtotal,
        discount: inv.discount,
        total: inv.total,
        paidAmount: inv.paidAmount,
        remainingAmount: inv.remainingAmount,
        paymentStatus: inv.paymentStatus,
        posSession: inv.posSession,
        items: returnableItems,
        returnableCount: returnableItems.length,
        hasReturnable: returnableItems.length > 0,
      };
    });

    let filtered = result;
    if (q && q.trim()) {
      const term = q.trim().toLowerCase();
      filtered = result.filter(
        (inv) =>
          inv.serialNumber?.toLowerCase().includes(term) ||
          inv.customerName?.toLowerCase().includes(term) ||
          inv.client?.name?.toLowerCase().includes(term) ||
          inv.items.some(
            (it) =>
              it.productName?.toLowerCase().includes(term) ||
              it.barcode?.toLowerCase().includes(term) ||
              it.productSerial?.toLowerCase().includes(term)
          )
      );
    }

    res.json(filtered);
  } catch (error) {
    console.error('Returnable error:', error);
    res.status(500).json({ message: error.message });
  }
});

// ============================================================
//  Get one invoice
//  ⚠️ بعد analytics و stats و sale/returnable
// ============================================================
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: 'الفاتورة غير موجودة' });
    }
    const invoice = await Invoice.findOne({ _id: req.params.id, ...tenantFilter(req) })
      .populate('supplier', 'name serialNumber phone')
      .populate('client', 'name serialNumber phone invoiceLimit currentBalance')
      .populate('createdBy', 'username name')
      .populate('posSession', 'serialNumber status openedAt');
    if (!invoice) return res.status(404).json({ message: 'الفاتورة غير موجودة' });
    res.json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create purchase invoice
router.post('/purchase', transactional(async (req, res) => {
  try {
    const { supplierId, items, paidAmount, discount, notes } = req.body;

    if (!supplierId) return res.status(400).json({ message: 'المورد مطلوب' });
    if (!items || !items.length) return res.status(400).json({ message: 'أضف صنفاً واحداً على الأقل' });

    const supplier = await Supplier.findOne({ _id: supplierId, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });

    const invoiceItems = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: `الصنف غير موجود: ${item.productId}` });

      const enteredQty = Number(item.quantity);
      const factor = Number(item.unitFactor || 1);
      const price = Number(item.unitPrice);
      if (!Number.isFinite(enteredQty) || enteredQty <= 0 || !Number.isFinite(factor) || factor <= 0 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'الكمية أو الوحدة أو السعر غير صالح' });
      }
      const productUnits = Array.isArray(product.units) && product.units.length
        ? product.units
        : [{ name: product.packagingType || 'وحدة', factor: 1 }];
      const requestedUnitName = item.unitName || product.packagingType || 'وحدة';
      const selectedUnit = productUnits.find((u) => u.name === requestedUnitName && Math.abs(Number(u.factor) - factor) < 1e-9);
      if (!selectedUnit) return res.status(400).json({ message: `الوحدة المحددة غير معرفة للصنف "${product.name}"` });

      const baseQty = enteredQty / factor;
      const baseUnitPrice = price * factor;
      product.currentBalance = Number((Number(product.currentBalance || 0) + baseQty).toFixed(6));
      if (price > 0) product.purchasePrice = baseUnitPrice;
      await product.save();
      await logStockMove(req, product, 'purchase', baseQty, 'purchase', req.user._id, `${enteredQty} ${selectedUnit.name}`);

      invoiceItems.push({
        product: product._id,
        productName: product.name,
        productSerial: product.serialNumber,
        barcode: product.barcode || '',
        quantity: baseQty,
        enteredQuantity: enteredQty,
        unitName: selectedUnit.name,
        unitFactor: factor,
        unitPrice: price,
        costPrice: baseUnitPrice,
        total: enteredQty * price,
      });
    }

    const paid = optionalNumber(paidAmount);
    const disc = optionalNumber(discount);
    const subtotal = invoiceItems.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isFinite(paid) || paid < 0 || !Number.isFinite(disc) || disc < 0 || disc > subtotal || paid > subtotal - disc) {
      return res.status(400).json({ message: 'قيمة الخصم أو المدفوع غير صحيحة، ولا يمكن أن يتجاوز المدفوع إجمالي الفاتورة' });
    }

    const invoice = await Invoice.create({
      company: getCompanyId(req),
      warehouse: (await defaultWarehouse(req))._id,
      type: 'purchase',
      supplier: supplier._id,
      items: invoiceItems,
      discount: disc,
      paidAmount: paid,
      notes: notes || '',
      createdBy: req.user._id,
    });

    const remaining = invoice.remainingAmount;
    if (remaining > 0) {
      supplier.currentBalance = (supplier.currentBalance || 0) + remaining;
      await supplier.save();
    }
    if (invoice.total > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'supplier',
        partyId: supplier._id,
        partyModel: 'Supplier',
        type: 'debit',
        amount: invoice.total,
        note: `فاتورة شراء ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    if (paid > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'supplier',
        partyId: supplier._id,
        partyModel: 'Supplier',
        type: 'credit',
        amount: paid,
        note: `دفعة على فاتورة ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    const populated = await Invoice.findOne({ _id: invoice._id })
      .populate('supplier', 'name serialNumber phone')
      .populate('createdBy', 'username name');

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}));

// Create sale invoice
router.post('/sale', transactional(async (req, res) => {
  try {
    const { clientId, customerName, items, paidAmount, discount, notes } = req.body;

    if (!items || !items.length) return res.status(400).json({ message: 'أضف صنفاً واحداً على الأقل' });

    let client = null;
    if (clientId) {
      client = await Client.findOne({ _id: clientId, ...tenantFilter(req) });
      if (!client) return res.status(404).json({ message: 'العميل غير موجود' });
    }

    const openSession = await getOpenPosSession(req);

    const invoiceItems = [];
    const stockChanges = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: 'الصنف غير موجود' });

      const enteredQty = Number(item.quantity);
      const factor = Number(item.unitFactor || 1);
      const price = Number(item.unitPrice);
      if (!Number.isFinite(enteredQty) || enteredQty <= 0 || !Number.isFinite(factor) || factor <= 0 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'الكمية أو الوحدة أو السعر غير صالح' });
      }
      const productUnits = Array.isArray(product.units) && product.units.length
        ? product.units
        : [{ name: product.packagingType || 'وحدة', factor: 1 }];
      const requestedUnitName = item.unitName || product.packagingType || 'وحدة';
      const selectedUnit = productUnits.find((u) => u.name === requestedUnitName && Math.abs(Number(u.factor) - factor) < 1e-9);
      if (!selectedUnit) return res.status(400).json({ message: `الوحدة المحددة غير معرفة للصنف "${product.name}"` });

      const baseQty = enteredQty / factor;
      const available = Number(product.currentBalance || 0);
      if (available + 1e-9 < baseQty) {
        return res.status(400).json({
          message: `رصيد غير كافٍ للصنف "${product.name}" — المتاح: ${available} ${product.packagingType || ''}`,
        });
      }

      product.currentBalance = Number((available - baseQty).toFixed(6));
      await product.save();
      stockChanges.push({ productId: product._id, baseQty });
      await logStockMove(req, product, 'sale', -baseQty, 'sale', req.user._id, `${enteredQty} ${selectedUnit.name}`);

      invoiceItems.push({
        product: product._id,
        productName: product.name,
        productSerial: product.serialNumber,
        barcode: product.barcode || '',
        quantity: baseQty,
        enteredQuantity: enteredQty,
        unitName: selectedUnit.name,
        unitFactor: factor,
        unitPrice: price,
        costPrice: product.purchasePrice || 0,
        total: enteredQty * price,
      });
    }

    const paid = optionalNumber(paidAmount);
    const disc = optionalNumber(discount);
    const saleSubtotal = invoiceItems.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isFinite(paid) || paid < 0 || !Number.isFinite(disc) || disc < 0 || disc > saleSubtotal || paid > saleSubtotal - disc) {
      return res.status(400).json({ message: 'قيمة الخصم أو المدفوع غير صحيحة، ولا يمكن أن يتجاوز المدفوع إجمالي الفاتورة' });
    }

    const subtotal = invoiceItems.reduce((s, i) => s + i.total, 0);
    const total = Math.max(0, subtotal - disc);
    const remaining = Math.max(0, total - paid);

    if (client && client.invoiceLimit > 0) {
      const newBalance = (client.currentBalance || 0) + remaining;
      if (newBalance > client.invoiceLimit) {
        for (const item of items) {
          const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
          if (product) {
            product.currentBalance += Number(item.quantity) / Number(item.unitFactor || 1);
            await product.save();
          }
        }
        return res.status(400).json({
          message: `تجاوز حد الفواتير للعميل. الرصيد الحالي ${client.currentBalance} + المتبقي ${remaining} > الليمت ${client.invoiceLimit}`,
        });
      }
    }

    const invoice = await Invoice.create({
      company: getCompanyId(req),
      warehouse: (await defaultWarehouse(req))._id,
      type: 'sale',
      client: client?._id,
      customerName: client ? client.name : (customerName || 'عميل نقدي'),
      posSession: openSession?._id || null,
      items: invoiceItems,
      discount: disc,
      paidAmount: paid,
      notes: notes || '',
      createdBy: req.user._id,
    });

    if (client && remaining > 0) {
      client.currentBalance = (client.currentBalance || 0) + remaining;
      await client.save();
    }
    if (client && invoice.total > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'client',
        partyId: client._id,
        partyModel: 'Client',
        type: 'debit',
        amount: invoice.total,
        note: `فاتورة بيع ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    if (client && paid > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'client',
        partyId: client._id,
        partyModel: 'Client',
        type: 'credit',
        amount: paid,
        note: `دفعة على فاتورة ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    const populated = await Invoice.findOne({ _id: invoice._id })
      .populate('client', 'name serialNumber phone')
      .populate('createdBy', 'username name');

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}));

// Add payment to existing invoice
router.post('/:id/payment', transactional(async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: 'الفاتورة غير موجودة' });
    }
    const { amount } = req.body;
    const pay = Number(amount);
    if (!pay || pay <= 0) return res.status(400).json({ message: 'مبلغ غير صالح' });

    const invoice = await Invoice.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!invoice) return res.status(404).json({ message: 'الفاتورة غير موجودة' });
    if (invoice.isReturn) return res.status(400).json({ message: 'لا يمكن تسجيل دفعة على فاتورة مرتجع' });
    if (invoice.remainingAmount <= 0) return res.status(400).json({ message: 'الفاتورة مدفوعة بالكامل' });

    const actualPay = Math.min(pay, invoice.remainingAmount);
    invoice.paidAmount += actualPay;
    await invoice.save();

    if (invoice.type === 'sale' && invoice.client) {
      const client = await Client.findOne({ _id: invoice.client, ...tenantFilter(req) });
      if (client) {
        client.currentBalance = Math.max(0, (client.currentBalance || 0) - actualPay);
        await client.save();
        await Transaction.create({
          company: getCompanyId(req),
          partyType: 'client',
          partyId: client._id,
          partyModel: 'Client',
          type: 'credit',
          amount: actualPay,
          note: `تسديد على فاتورة ${invoice.serialNumber}`,
          reference: invoice.serialNumber,
          createdBy: req.user._id,
        });
      }
    }

    if (invoice.type === 'purchase' && invoice.supplier) {
      const supplier = await Supplier.findOne({ _id: invoice.supplier, ...tenantFilter(req) });
      if (supplier) {
        supplier.currentBalance = Math.max(0, (supplier.currentBalance || 0) - actualPay);
        await supplier.save();
        await Transaction.create({
          company: getCompanyId(req),
          partyType: 'supplier',
          partyId: supplier._id,
          partyModel: 'Supplier',
          type: 'credit',
          amount: actualPay,
          note: `تسديد على فاتورة ${invoice.serialNumber}`,
          reference: invoice.serialNumber,
          createdBy: req.user._id,
        });
      }
    }

    res.json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}));

// ========== Returns ==========

async function logMovement({ companyId, product, type, quantity, reference, note, userId, req }) {
  const warehouse = await defaultWarehouse(req);
  product.warehouseBalances = product.warehouseBalances || [];
  const delta = type === 'purchase_return' ? -Math.abs(Number(quantity)) : Math.abs(Number(quantity));
  let row = product.warehouseBalances.find(x => String(x.warehouse) === String(warehouse._id));
  if (!row) { const legacyEmpty = product.warehouseBalances.length === 0; product.warehouseBalances.push({ warehouse:warehouse._id, quantity:legacyEmpty && warehouse.isDefault ? Math.max(0, Number(product.currentBalance||0)-delta) : 0 }); row=product.warehouseBalances.find(x=>String(x.warehouse)===String(warehouse._id)); }
  row.quantity = Number((Number(row.quantity || 0) + delta).toFixed(6));
  if (row.quantity < -1e-8) throw new Error(`رصيد المخزن ${warehouse.name} غير كافٍ للصنف ${product.name}`);
  await product.save();
  await StockMovement.create({
    company: companyId, warehouse:warehouse._id,
    product: product._id,
    productName: product.name,
    productSerial: product.serialNumber,
    type,
    quantity,
    balanceAfter: row.quantity,
    reference: reference || '',
    note: note || '',
    createdBy: userId,
  });
}

// Purchase return
router.post('/purchase-return', transactional(async (req, res) => {
  try {
    const { supplierId, items, refundAmount, notes } = req.body;
    if (!supplierId) return res.status(400).json({ message: 'المورد مطلوب' });
    if (!items?.length) return res.status(400).json({ message: 'أضف أصنافاً' });

    const supplier = await Supplier.findOne({ _id: supplierId, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });

    const invoiceItems = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: 'صنف غير موجود' });
      const qty = Number(item.quantity);
      const price = Number(item.unitPrice);
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'الكمية أو السعر غير صالح' });
      if ((product.currentBalance || 0) < qty) {
        return res.status(400).json({ message: `رصيد غير كافٍ: ${product.name}` });
      }
      product.currentBalance -= qty;
      await product.save();
      await logMovement({
        companyId: getCompanyId(req), product, type: 'purchase_return', quantity: -qty,
        reference: 'PR-pending', note: notes || '', userId: req.user._id, req,
      });
      invoiceItems.push({
        product: product._id, productName: product.name,
        productSerial: product.serialNumber, barcode: product.barcode || '',
        quantity: qty, unitPrice: price, total: qty * price,
      });
    }

    const refund = optionalNumber(refundAmount);
    const retTotal = invoiceItems.reduce((sum, item) => sum + item.total, 0);
    if (!Number.isFinite(refund) || refund < 0 || refund > retTotal) return res.status(400).json({ message: 'قيمة المبلغ المسترد يجب أن تكون بين صفر وإجمالي المرتجع' });

    const invoice = await Invoice.create({
      company: getCompanyId(req),
      warehouse: (await defaultWarehouse(req))._id,
      type: 'purchase',
      isReturn: true,
      returnType: 'purchase_return',
      supplier: supplier._id,
      items: invoiceItems,
      paidAmount: 0,
      refundAmount: refund,
      discount: 0,
      notes: 'مرتجع شراء | ' + (notes || ''),
      createdBy: req.user._id,
    });

    supplier.currentBalance = (supplier.currentBalance || 0) - retTotal + refund;
    await supplier.save();

    if (retTotal > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'supplier', partyId: supplier._id, partyModel: 'Supplier',
        type: 'credit', amount: retTotal,
        note: `مرتجع شراء ${invoice.serialNumber}`, reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }
    if (refund > 0) await Transaction.create({
      company: getCompanyId(req), partyType: 'supplier', partyId: supplier._id, partyModel: 'Supplier',
      type: 'debit', amount: refund, note: `مبلغ مسترد نقداً من المورد ${invoice.serialNumber}`,
      reference: invoice.serialNumber, createdBy: req.user._id,
    });

    res.status(201).json(invoice);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}));

// Sale return
router.post('/sale-return', transactional(async (req, res) => {
  try {
    const { clientId, customerName, items, refundAmount, notes, originalInvoiceId } = req.body;
    if (!items?.length) return res.status(400).json({ message: 'أضف أصنافاً' });

    let client = null;
    if (clientId) {
      client = await Client.findOne({ _id: clientId, ...tenantFilter(req) });
      if (!client) return res.status(404).json({ message: 'العميل غير موجود' });
    }

    // التحقق من الفاتورة الأصلية (لو اتبعتت)
    let originalInvoice = null;
    if (originalInvoiceId) {
      if (!mongoose.Types.ObjectId.isValid(originalInvoiceId)) {
        return res.status(400).json({ message: 'رقم الفاتورة الأصلية غير صالح' });
      }
      originalInvoice = await Invoice.findOne({ _id: originalInvoiceId, ...tenantFilter(req) });
      if (!originalInvoice) return res.status(404).json({ message: 'الفاتورة الأصلية غير موجودة' });
      if (originalInvoice.type !== 'sale') return res.status(400).json({ message: 'الفاتورة الأصلية ليست فاتورة بيع' });
      if (originalInvoice.isReturn) return res.status(400).json({ message: 'لا يمكن عمل مرتجع من فاتورة مرتجع' });
    }

    const openSession = await getOpenPosSession(req);

    const invoiceItems = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: 'صنف غير موجود' });
      const qty = Number(item.quantity);
      const price = Number(item.unitPrice);
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'الكمية أو السعر غير صالح' });
      }

      // لو فيه فاتورة أصلية، نتحقق من الكمية المتاحة للإرجاع
      if (originalInvoice) {
        const originalItem = originalInvoice.items.find(
          (it) => String(it.product) === String(item.productId)
        );
        if (!originalItem) {
          return res.status(400).json({ message: `الصنف "${product.name}" غير موجود في الفاتورة الأصلية` });
        }

        const prevReturns = await Invoice.find({
          ...tenantFilter(req),
          type: 'sale',
          isReturn: true,
          originalInvoice: originalInvoice._id,
        })
          .select('items')
          .lean();

        let previouslyReturned = 0;
        for (const r of prevReturns) {
          for (const it of r.items || []) {
            if (String(it.product) === String(item.productId)) {
              previouslyReturned += Number(it.quantity || 0);
            }
          }
        }

        const maxReturnable = Number(originalItem.quantity) - previouslyReturned;
        if (qty > maxReturnable + 1e-6) {
          return res.status(400).json({
            message: `الكمية المرتجعة للصنف "${product.name}" تتجاوز المتاح (${maxReturnable.toFixed(2)})`,
          });
        }
      }

      product.currentBalance = (product.currentBalance || 0) + qty;
      await product.save();
      await logMovement({
        companyId: getCompanyId(req), product, type: 'sale_return', quantity: qty,
        reference: originalInvoice ? originalInvoice.serialNumber : 'SR-pending',
        note: notes || '', userId: req.user._id, req,
      });
      invoiceItems.push({
        product: product._id, productName: product.name,
        productSerial: product.serialNumber, barcode: product.barcode || '',
        quantity: qty, unitPrice: price, total: qty * price,
        enteredQuantity: Number(item.quantity) || qty,
        unitName: item.unitName || '',
        unitFactor: Number(item.unitFactor) || 1,
        costPrice: Number(item.costPrice) || 0,
      });
    }

    const retTotal = invoiceItems.reduce((sum, item) => sum + item.total, 0);

    let refund;
    if (refundAmount === undefined || refundAmount === null || refundAmount === '') {
      refund = retTotal;
    } else {
      refund = Number(refundAmount);
    }

    if (!client) {
      refund = retTotal;
    }

    if (!Number.isFinite(refund) || refund < 0 || refund > retTotal) {
      return res.status(400).json({ message: 'قيمة المبلغ المسترد يجب أن تكون بين صفر وإجمالي المرتجع' });
    }

    const invoice = await Invoice.create({
      company: getCompanyId(req),
      warehouse: (await defaultWarehouse(req))._id,
      type: 'sale',
      isReturn: true,
      returnType: 'sale_return',
      originalInvoice: originalInvoice ? originalInvoice._id : null,
      client: client?._id,
      customerName: client ? client.name : (customerName || 'مرتجع'),
      posSession: openSession?._id || null,
      items: invoiceItems,
      paidAmount: 0,
      refundAmount: refund,
      notes: 'مرتجع بيع | ' + (notes || ''),
      createdBy: req.user._id,
    });

    if (client) {
      client.currentBalance = (client.currentBalance || 0) - retTotal + refund;
      await client.save();

      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'client', partyId: client._id, partyModel: 'Client',
        type: 'credit', amount: retTotal,
        note: `مرتجع بيع ${invoice.serialNumber}`, reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
      if (refund > 0) await Transaction.create({
        company: getCompanyId(req), partyType: 'client', partyId: client._id, partyModel: 'Client',
        type: 'debit', amount: refund, note: `مبلغ مردود نقداً للعميل ${invoice.serialNumber}`,
        reference: invoice.serialNumber, createdBy: req.user._id,
      });
    }

    res.status(201).json(invoice);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}));

module.exports = router;
