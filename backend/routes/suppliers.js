const express = require('express');
const router = express.Router();
const transactional = require('../middleware/transaction');
const { body, validationResult } = require('express-validator');
const Supplier = require('../models/Supplier');
const Transaction = require('../models/Transaction');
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

router.get('/', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const suppliers = await Supplier.find(tenantFilter(req)).sort({ createdAt: -1 });
    res.json(suppliers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const supplier = await Supplier.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });
    res.json(supplier);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/:id/statement', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const supplier = await Supplier.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });

    const transactions = await Transaction.find({
      company: getCompanyId(req),
      partyType: 'supplier',
      partyId: supplier._id,
    }).sort({ createdAt: -1 });

    res.json({ supplier, transactions });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('اسم المورد مطلوب'),
    body('phone').trim().notEmpty().withMessage('رقم التليفون مطلوب'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      if (!ensureTenant(req, res)) return;
      const { name, phone, phone2, address } = req.body;
      const supplier = await Supplier.create({
        company: getCompanyId(req),
        name,
        phone,
        phone2: phone2 || '',
        address: address || '',
        createdBy: req.user._id,
      });
      res.status(201).json(supplier);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

router.post(
  '/:id/transaction',
  [
    body('type').isIn(['debit', 'credit', 'adjust']).withMessage('نوع الحركة غير صالح'),
    body('amount').isFloat({ min: 0.01 }).withMessage('المبلغ غير صالح'),
  ],
  transactional(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      if (!ensureTenant(req, res)) return;
      const supplier = await Supplier.findOne({ _id: req.params.id, ...tenantFilter(req) });
      if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });

      const { type, amount, note, reference } = req.body;
      const numAmount = Number(amount);

      if (type === 'debit') {
        supplier.currentBalance += numAmount;
      } else if (type === 'credit') {
        supplier.currentBalance -= numAmount;
      } else if (type === 'adjust') {
        supplier.currentBalance += numAmount;
      }

      await supplier.save();

      const tx = await Transaction.create({
        company: getCompanyId(req),
        partyType: 'supplier',
        partyId: supplier._id,
        partyModel: 'Supplier',
        type,
        amount: numAmount,
        note: note || '',
        reference: reference || '',
        createdBy: req.user._id,
      });

      res.status(201).json({ transaction: tx, supplier });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  })
);

router.put('/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const supplier = await Supplier.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });

    const { name, phone, phone2, address, isActive } = req.body;
    if (name !== undefined) supplier.name = name;
    if (phone !== undefined) supplier.phone = phone;
    if (phone2 !== undefined) supplier.phone2 = phone2;
    if (address !== undefined) supplier.address = address;
    if (isActive !== undefined) supplier.isActive = isActive;

    await supplier.save();
    res.json(supplier);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.delete('/:id', transactional(async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const supplier = await Supplier.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });
    const [invoiceCount, transactionCount] = await Promise.all([
      Invoice.countDocuments({ company: getCompanyId(req), supplier: supplier._id }),
      Transaction.countDocuments({ company: getCompanyId(req), partyType: 'supplier', partyId: supplier._id }),
    ]);
    if (invoiceCount || transactionCount) return res.status(409).json({ message: 'لا يمكن حذف مورد له فواتير أو حركات حساب سابقة. يمكنك تعطيله بدلاً من الحذف.' });
    await supplier.deleteOne();
    res.json({ message: 'تم حذف المورد بنجاح' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}));

module.exports = router;
