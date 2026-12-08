const express = require('express');
const router = express.Router();
const transactional = require('../middleware/transaction');
const { body, validationResult } = require('express-validator');
const Client = require('../models/Client');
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
    const clients = await Client.find(tenantFilter(req)).sort({ createdAt: -1 });
    res.json(clients);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const client = await Client.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!client) return res.status(404).json({ message: 'العميل غير موجود' });
    res.json(client);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/:id/statement', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const client = await Client.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!client) return res.status(404).json({ message: 'العميل غير موجود' });

    const transactions = await Transaction.find({
      company: getCompanyId(req),
      partyType: 'client',
      partyId: client._id,
    }).sort({ createdAt: -1 });

    res.json({ client, transactions });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('اسم العميل مطلوب'),
    body('phone').trim().notEmpty().withMessage('رقم التليفون مطلوب'),
    body('invoiceLimit').isFloat({ min: 0 }).withMessage('حد الفواتير غير صالح'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      if (!ensureTenant(req, res)) return;
      const { name, phone, phone2, address, invoiceLimit } = req.body;
      const client = await Client.create({
        company: getCompanyId(req),
        name,
        phone,
        phone2: phone2 || '',
        address: address || '',
        invoiceLimit: Number(invoiceLimit) || 0,
        createdBy: req.user._id,
      });
      res.status(201).json(client);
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
      const client = await Client.findOne({ _id: req.params.id, ...tenantFilter(req) });
      if (!client) return res.status(404).json({ message: 'العميل غير موجود' });

      const { type, amount, note, reference } = req.body;
      const numAmount = Number(amount);

      if (type === 'debit') {
        client.currentBalance += numAmount;
      } else if (type === 'credit') {
        client.currentBalance -= numAmount;
      } else if (type === 'adjust') {
        client.currentBalance += numAmount;
      }

      await client.save();

      const tx = await Transaction.create({
        company: getCompanyId(req),
        partyType: 'client',
        partyId: client._id,
        partyModel: 'Client',
        type,
        amount: numAmount,
        note: note || '',
        reference: reference || '',
        createdBy: req.user._id,
      });

      res.status(201).json({ transaction: tx, client });
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  })
);

router.put('/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const client = await Client.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!client) return res.status(404).json({ message: 'العميل غير موجود' });

    const { name, phone, phone2, address, invoiceLimit, isActive } = req.body;
    if (name !== undefined) client.name = name;
    if (phone !== undefined) client.phone = phone;
    if (phone2 !== undefined) client.phone2 = phone2;
    if (address !== undefined) client.address = address;
    if (invoiceLimit !== undefined) client.invoiceLimit = Number(invoiceLimit);
    if (isActive !== undefined) client.isActive = isActive;

    await client.save();
    res.json(client);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.delete('/:id', transactional(async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const client = await Client.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!client) return res.status(404).json({ message: 'العميل غير موجود' });
    const [invoiceCount, transactionCount] = await Promise.all([
      Invoice.countDocuments({ company: getCompanyId(req), client: client._id }),
      Transaction.countDocuments({ company: getCompanyId(req), partyType: 'client', partyId: client._id }),
    ]);
    if (invoiceCount || transactionCount) return res.status(409).json({ message: 'لا يمكن حذف عميل له فواتير أو حركات حساب سابقة. يمكنك تعطيله بدلاً من الحذف.' });
    await client.deleteOne();
    res.json({ message: 'تم حذف العميل بنجاح' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
}));

module.exports = router;
