const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { ALL_PERMISSIONS } = require('../models/User');
const { protect, getCompanyId, authorizePermission } = require('../middleware/auth');
const transactional = require('../middleware/transaction');

router.use(protect);
router.use(authorizePermission);

const requireUsersManage = (req, res, next) => {
  if (req.user.role === 'superadmin') {
    return res.status(403).json({ message: 'استخدم صفحة الشركات لإدارة مستخدمي الشركات' });
  }
  if (req.user.hasPermission('users.manage')) {
    return next();
  }
  return res.status(403).json({ message: 'ليس لديك صلاحية إدارة المستخدمين' });
};

router.get('/permissions-list', (req, res) => {
  const labels = {
    'dashboard': 'لوحة التحكم',
    'products.view': 'عرض الأصناف',
    'products.create': 'إنشاء صنف',
    'products.edit': 'تعديل صنف',
    'products.delete': 'حذف صنف',
    'clients.view': 'عرض العملاء',
    'clients.create': 'إنشاء عميل',
    'clients.edit': 'تعديل عميل',
    'suppliers.view': 'عرض الموردين',
    'suppliers.create': 'إنشاء مورد',
    'suppliers.edit': 'تعديل مورد',
    'invoices.purchase': 'فاتورة شراء',
    'invoices.sale': 'فاتورة بيع',
    'invoices.view': 'عرض الفواتير',
    'returns.purchase': 'مرتجع شراء',
    'returns.sale': 'مرتجع بيع',
    'warehouses.view': 'عرض المخازن',
    'warehouses.manage': 'إدارة المخازن',
    'warehouses.transfer': 'التحويل بين المخازن',
    'warehouses.statement': 'كشوف وحركة المخازن',
    'logs.view': 'عرض سجل العمليات',
    'inventory.view': 'المخزون',
    'inventory.adjust': 'تسوية المخزون',
    'movements.view': 'حركة الأصناف',
    'pos.use': 'نقطة البيع',
    'pos.handover': 'تسليم نقطة البيع',
    'pos.statement': 'كشف تسليم الدرج',
    'accounts.view': 'الحسابات',
    'shortages.view': 'كشكول النواقص',
    'settings.manage': 'إعدادات الشركة',
    'users.manage': 'إدارة المستخدمين',
  };
  res.json(ALL_PERMISSIONS.map((p) => ({ key: p, label: labels[p] || p })));
});

router.get('/', requireUsersManage, async (req, res) => {
  try {
    const companyId = getCompanyId(req);
    if (!companyId) return res.status(403).json({ message: 'لا توجد شركة مرتبطة' });
    const users = await User.find({ company: companyId }).select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post(
  '/',
  requireUsersManage,
  [
    body('username').trim().isLength({ min: 3 }),
    body('password').isLength({ min: 12 }),
  ],
  transactional(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    try {
      const companyId = getCompanyId(req);
      if (!companyId) return res.status(403).json({ message: 'لا توجد شركة مرتبطة' });

      const { username, password, name, role, permissions } = req.body;
      if (await User.findOne({ username })) {
        return res.status(400).json({ message: 'اسم المستخدم موجود مسبقاً' });
      }
      const user = await User.create({
        username,
        password,
        name: name || username,
        role: role === 'admin' ? 'admin' : 'user',
        company: companyId,
        permissions: Array.isArray(permissions) ? permissions.filter((p) => ALL_PERMISSIONS.includes(p)) : [],
      });
      const obj = user.toObject();
      delete obj.password;
      res.status(201).json(obj);
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  })
);

router.put('/:id', requireUsersManage, transactional(async (req, res) => {
  try {
    const companyId = getCompanyId(req);
    const user = await User.findOne({ _id: req.params.id, company: companyId });
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    if (user.role === 'superadmin') {
      return res.status(403).json({ message: 'لا يمكن تعديل المشرف العام' });
    }
    const { name, role, permissions, isActive, password } = req.body;
    if (name !== undefined) user.name = name;
    if (role !== undefined && role !== 'superadmin') user.role = role;
    if (permissions !== undefined) user.permissions = Array.isArray(permissions) ? permissions.filter((p) => ALL_PERMISSIONS.includes(p)) : [];
    if (isActive !== undefined) user.isActive = isActive;
    if (password && password.length < 12) return res.status(400).json({ message: 'كلمة المرور يجب ألا تقل عن 12 حرفاً' });
    if (password) user.password = password;
    await user.save();
    const obj = user.toObject();
    delete obj.password;
    res.json(obj);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}));

router.delete('/:id', requireUsersManage, transactional(async (req, res) => {
  try {
    if (req.user._id.toString() === req.params.id) {
      return res.status(400).json({ message: 'لا يمكنك حذف حسابك' });
    }
    const companyId = getCompanyId(req);
    const user = await User.findOne({ _id: req.params.id, company: companyId });
    if (!user) return res.status(404).json({ message: 'المستخدم غير موجود' });
    await user.deleteOne();
    res.json({ message: 'تم الحذف' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}));

module.exports = router;
