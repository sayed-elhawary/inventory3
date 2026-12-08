const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const Warehouse = require('../models/Warehouse');
const Invoice = require('../models/Invoice');
const { protect, tenantFilter, getCompanyId, authorizePermission } = require('../middleware/auth');
const upload = require('../middleware/upload');
const transactional = require('../middleware/transaction');

router.use(protect);
router.use(authorizePermission);

const ensureTenant = (req, res) => {
  if (req.user.role === 'superadmin') {
    res.status(403).json({ message: 'المشرف العام يدير الشركات فقط، ليس بيانات التشغيل' });
    return false;
  }
  if (!getCompanyId(req)) {
    res.status(403).json({ message: 'لا توجد شركة مرتبطة بحسابك' });
    return false;
  }
  return true;
};

/**
 * يبني مصفوفة الوحدات من body.units
 * - يضمن وجود وحدة أساسية واحدة فقط (factor = 1)
 * - يضمن إن كل factor > 0
 * - يضمن إن الوحدة الأساسية = packagingType
 * - بيرتب الوحدات تصاعدياً حسب factor
 * - يتحقق من صحة العلاقات الهرمية (كل factor لازم يكون من مضاعفات factor الأصغر منه؟ اختياري)
 */
function buildUnits(rawUnits, packagingType) {
  let units = [];

  if (rawUnits) {
    try {
      const parsed = typeof rawUnits === 'string' ? JSON.parse(rawUnits) : rawUnits;
      if (!Array.isArray(parsed)) throw new Error('not array');

      units = parsed
        .map((u) => ({
          name: String(u.name || '').trim(),
          factor: Number(u.factor),
          barcode: u.barcode ? String(u.barcode).trim() : '',
          sellingPrice: u.sellingPrice !== undefined && u.sellingPrice !== '' ? Number(u.sellingPrice) : null,
          purchasePrice: u.purchasePrice !== undefined && u.purchasePrice !== '' ? Number(u.purchasePrice) : null,
          isBase: false,
        }))
        .filter((u) => u.name && Number.isFinite(u.factor) && u.factor > 0);
    } catch {
      throw new Error('تعريف الوحدات غير صالح');
    }
  }

  // ضمان وجود وحدة أساسية = packagingType بـ factor 1
  let base = units.find((u) => String(u.name) === String(packagingType) && Number(u.factor) === 1);
  if (!base) {
    // لو فيه وحدة factor=1 بس باسم مختلف، نعمل rename
    base = units.find((u) => Number(u.factor) === 1);
    if (base) {
      base.name = packagingType;
    } else {
      units.unshift({ name: packagingType, factor: 1, barcode: '', sellingPrice: null, purchasePrice: null, isBase: true });
      base = units[0];
    }
  }

  // نمسح أي وحدة أساسية تانية
  units.forEach((u) => { u.isBase = false; });
  base.factor = 1;
  base.isBase = true;

  // منع تكرار نفس اسم الوحدة
  const seen = new Set();
  units = units.filter((u) => {
    const key = u.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // ترتيب تصاعدي حسب factor
  units.sort((a, b) => a.factor - b.factor);

  return units;
}

router.get('/', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const products = await Product.find(tenantFilter(req))
      .sort({ createdAt: -1 })
      .populate('createdBy', 'username name');
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const filter = tenantFilter(req);
    const totalProducts = await Product.countDocuments(filter);
    const totalStock = await Product.aggregate([
      { $match: filter },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);
    const totalValue = await Product.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          purchaseValue: { $sum: { $multiply: ['$currentBalance', '$purchasePrice'] } },
          sellingValue: { $sum: { $multiply: ['$currentBalance', '$sellingPrice'] } },
        },
      },
    ]);

    const zeroStock = await Product.countDocuments({ ...filter, currentBalance: { $lte: 0 } });
    const lowStock = await Product.countDocuments({ ...filter, currentBalance: { $gt: 0, $lte: 5 } });

    res.json({
      totalProducts,
      totalStock: totalStock[0]?.total || 0,
      purchaseValue: totalValue[0]?.purchaseValue || 0,
      sellingValue: totalValue[0]?.sellingValue || 0,
      zeroStock,
      lowStock,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const product = await Product.findOne({ _id: req.params.id, ...tenantFilter(req) }).populate(
      'createdBy',
      'username name'
    );
    if (!product) {
      return res.status(404).json({ message: 'الصنف غير موجود' });
    }
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post(
  '/',
  upload.array('images', 5),
  [
    body('name').trim().notEmpty().withMessage('اسم الصنف مطلوب'),
    body('packagingType').trim().notEmpty().withMessage('نوع التعبئة مطلوب'),
    body('openingBalance').isFloat({ min: 0 }).withMessage('الرصيد الافتتاحي غير صالح'),
    body('purchasePrice').isFloat({ min: 0 }).withMessage('سعر الشراء غير صالح'),
    body('sellingPrice').isFloat({ min: 0 }).withMessage('سعر البيع غير صالح'),
  ],
  transactional(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      if (!ensureTenant(req, res)) return;
      const companyId = getCompanyId(req);
      const { name, packagingType, openingBalance, purchasePrice, sellingPrice, barcode } = req.body;

      let units;
      try {
        units = buildUnits(req.body.units, packagingType);
      } catch (e) {
        return res.status(400).json({ message: e.message });
      }

      const images = req.files ? req.files.map((f) => f.filename) : [];

      let defaultWarehouse = await Warehouse.findOne({ company:companyId, isDefault:true, isActive:true });
      if (!defaultWarehouse) defaultWarehouse = await Warehouse.create({ company:companyId, name:'المخزن الرئيسي', code:'MAIN', isDefault:true, createdBy:req.user._id });
      const product = await Product.create({
        company: companyId,
        warehouseBalances: [{ warehouse:defaultWarehouse._id, quantity:Number(openingBalance) }],
        name,
        packagingType,
        units,
        baseUnit: packagingType,
        openingBalance: Number(openingBalance),
        purchasePrice: Number(purchasePrice),
        sellingPrice: Number(sellingPrice),
        barcode: barcode || '',
        images,
        createdBy: req.user._id,
      });

      if (Number(product.currentBalance || 0) !== 0) {
        await StockMovement.create({
          company: companyId, warehouse:defaultWarehouse._id, product: product._id, productName: product.name,
          productSerial: product.serialNumber, type: 'opening',
          quantity: product.currentBalance, balanceAfter: product.currentBalance,
          reference: 'OPENING', note: 'رصيد افتتاحي عند إنشاء الصنف', createdBy: req.user._id,
        });
      }
      res.status(201).json(product);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  })
);

router.put('/:id', upload.array('images', 5), transactional(async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const product = await Product.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!product) {
      return res.status(404).json({ message: 'الصنف غير موجود' });
    }

    const { name, packagingType, openingBalance, purchasePrice, sellingPrice, barcode, currentBalance } =
      req.body;

    if (name) product.name = name;

    // لو اتغير packagingType لازم نعيد بناء الوحدات
    let newPackaging = packagingType || product.packagingType;
    if (packagingType && packagingType !== product.packagingType) {
      product.packagingType = packagingType;
    }

    if (req.body.units !== undefined) {
      try {
        product.units = buildUnits(req.body.units, newPackaging);
        product.baseUnit = newPackaging;
      } catch (e) {
        return res.status(400).json({ message: e.message });
      }
    }

    if (openingBalance !== undefined && Number(openingBalance) !== Number(product.openingBalance)) {
      return res.status(400).json({ message: 'لا يمكن تعديل الرصيد الافتتاحي بعد إنشاء الصنف. استخدم حركة تسوية مخزون موثقة.' });
    }
    if (currentBalance !== undefined && Number(currentBalance) !== Number(product.currentBalance)) {
      return res.status(400).json({ message: 'لا يمكن تعديل الرصيد الحالي مباشرة. استخدم حركة تسوية مخزون موثقة.' });
    }
    if (purchasePrice !== undefined) product.purchasePrice = Number(purchasePrice);
    if (sellingPrice !== undefined) product.sellingPrice = Number(sellingPrice);
    if (barcode !== undefined) product.barcode = barcode;

    if (req.files && req.files.length > 0) {
      const newImages = req.files.map((f) => f.filename);
      product.images = [...product.images, ...newImages];
    }

    await product.save();
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}));

router.delete('/:id', transactional(async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const product = await Product.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!product) {
      return res.status(404).json({ message: 'الصنف غير موجود' });
    }
    const [movementCount, invoiceCount] = await Promise.all([
      StockMovement.countDocuments({ company: getCompanyId(req), product: product._id }),
      Invoice.countDocuments({ company: getCompanyId(req), 'items.product': product._id }),
    ]);
    if (movementCount || invoiceCount) return res.status(409).json({ message: 'لا يمكن حذف صنف له حركات مخزون أو فواتير سابقة. اتركه محفوظاً ولا تستخدمه مستقبلاً.' });
    await product.deleteOne();
    res.json({ message: 'تم حذف الصنف' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}));

module.exports = router;
