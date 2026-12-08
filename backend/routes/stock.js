const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const Warehouse = require('../models/Warehouse');
const transactional = require('../middleware/transaction');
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

router.get('/inventory', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const products = await Product.find(tenantFilter(req)).sort({ name: 1 });
    res.json(products);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.get('/movements', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const { from, to, productId, type } = req.query;
    const filter = { ...tenantFilter(req) };
    if (productId) filter.product = productId;
    if (type) filter.type = type;

    const dateFilter = {};
    if (from) {
      const d = new Date(from);
      d.setHours(0, 0, 0, 0);
      dateFilter.$gte = d;
    }
    if (to) {
      const d = new Date(to);
      d.setHours(23, 59, 59, 999);
      dateFilter.$lte = d;
    }
    if (Object.keys(dateFilter).length) filter.createdAt = dateFilter;

    const movements = await StockMovement.find(filter)
      .populate('createdBy', 'username name')
      .sort({ createdAt: -1 })
      .limit(500);
    res.json(movements);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});


router.post('/adjust', transactional(async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const productId = req.body.productId;
    const delta = Number(req.body.quantityDelta);
    const note = String(req.body.note || '').trim();
    if (!productId || !Number.isFinite(delta) || delta === 0 || !note) {
      return res.status(400).json({ message: 'حدد الصنف وكمية التسوية غير الصفرية وسبب التسوية' });
    }
    const product = await Product.findOne({ _id: productId, ...tenantFilter(req) });
    if (!product) return res.status(404).json({ message: 'الصنف غير موجود' });
    const warehouse = req.body.warehouseId
      ? await Warehouse.findOne({ _id:req.body.warehouseId, company:getCompanyId(req), isActive:true })
      : await Warehouse.findOne({ company:getCompanyId(req), isDefault:true, isActive:true });
    if (!warehouse) return res.status(400).json({ message:'المخزن غير موجود أو غير نشط' });
    product.warehouseBalances = product.warehouseBalances || [];
    let row = product.warehouseBalances.find(x => String(x.warehouse) === String(warehouse._id));
    if (!row) { const legacyEmpty = product.warehouseBalances.length === 0; product.warehouseBalances.push({warehouse:warehouse._id,quantity:legacyEmpty && warehouse.isDefault?Math.max(0,Number(product.currentBalance||0)):0}); row=product.warehouseBalances.find(x=>String(x.warehouse)===String(warehouse._id)); }
    const warehouseNext = Number((Number(row.quantity||0) + delta).toFixed(6));
    if (warehouseNext < 0) return res.status(400).json({ message: `لا يمكن أن يصبح رصيد الصنف بالسالب في ${warehouse.name}` });
    row.quantity = warehouseNext;
    const nextBalance = Number((Number(product.currentBalance || 0) + delta).toFixed(6));
    if (nextBalance < 0) return res.status(400).json({ message: 'لا يمكن أن يصبح إجمالي رصيد الصنف بالسالب' });
    product.currentBalance = nextBalance;
    await product.save();
    const movement = await StockMovement.create({
      company: getCompanyId(req), warehouse:warehouse._id, product: product._id, productName: product.name,
      productSerial: product.serialNumber, type: 'adjust', quantity: delta,
      balanceAfter: warehouseNext, reference: 'MANUAL-ADJUSTMENT', note,
      createdBy: req.user._id,
    });
    res.status(201).json({ product, movement });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}));

module.exports = router;
