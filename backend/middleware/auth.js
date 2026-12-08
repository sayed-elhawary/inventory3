const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(decoded.id)
        .select('-password')
        .populate('company', 'name logo slug isActive');
      if (!req.user) {
        return res.status(401).json({ message: 'المستخدم غير موجود' });
      }
      if (!req.user.isActive) {
        return res.status(401).json({ message: 'الحساب معطل' });
      }
      // لو المستخدم تابع لشركة معطلّة
      if (req.user.role !== 'superadmin' && req.user.company && req.user.company.isActive === false) {
        return res.status(401).json({ message: 'الشركة معطلّة، تواصل مع الدعم' });
      }
      next();
    } catch (error) {
      return res.status(401).json({ message: 'غير مصرح، التوكن غير صالح' });
    }
  } else {
    return res.status(401).json({ message: 'غير مصرح، لا يوجد توكن' });
  }
};


const optionalProtect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return next();
  try {
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password').populate('company', 'name logo slug isActive');
    if (user && user.isActive && (user.role === 'superadmin' || !user.company || user.company.isActive !== false)) req.user = user;
  } catch (_) { /* Public branding remains available when token is absent/expired. */ }
  next();
};

/** يتطلب أن يكون المستخدم Super Admin (صاحب النظام) */
const requireSuperAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'superadmin') return next();
  return res.status(403).json({ message: 'للمشرف العام فقط' });
};

/** يُرجع فلتر الشركة للمستخدم الحالي — null للـ superadmin */
const tenantFilter = (req) => {
  if (req.user.role === 'superadmin') {
    // السوبر أدمن ممكن يمرّر companyId في query للعرض فقط (اختياري)
    if (req.query.companyId) return { company: req.query.companyId };
    return {}; // بدون فلتر = يشوف كل حاجة (نادر الاستخدام)
  }
  if (!req.user.company) {
    return { company: null }; // لن يطابق أي بيانات
  }
  const companyId = req.user.company._id || req.user.company;
  return { company: companyId };
};

/** يُرجع معرف الشركة للمستخدم (للكتابة) */
const getCompanyId = (req) => {
  if (req.user.role === 'superadmin') {
    // السوبر أدمن مش بيكتب بيانات تشغيلية عادة
    return req.body.company || req.query.companyId || null;
  }
  return req.user.company?._id || req.user.company || null;
};


/**
 * صلاحيات API حسب القسم والعملية.
 * صاحب النظام فقط يتجاوز الصلاحيات؛ مدير الشركة يخضع لنفس قائمة الصلاحيات.
 */
const authorizePermission = (req, res, next) => {
  if (req.user && req.user.role === 'superadmin') return next();

  const base = (req.baseUrl || '').replace('/api/', '');
  const path = (req.path || '/').replace(/\/+$/, '') || '/';
  const method = (req.method || 'GET').toUpperCase();
  let required = null;

  if (base === 'products') {
    if (method === 'GET') required = 'products.view';
    else if (method === 'POST') required = 'products.create';
    else if (method === 'PUT' || method === 'PATCH') required = 'products.edit';
    else if (method === 'DELETE') required = 'products.delete';
  } else if (base === 'clients') {
    if (method === 'GET') required = 'clients.view';
    else if (method === 'POST') required = 'clients.create';
    else if (method === 'PUT' || method === 'PATCH' || method === 'DELETE') required = 'clients.edit';
  } else if (base === 'suppliers') {
    if (method === 'GET') required = 'suppliers.view';
    else if (method === 'POST') required = 'suppliers.create';
    else if (method === 'PUT' || method === 'PATCH' || method === 'DELETE') required = 'suppliers.edit';
  } else if (base === 'invoices') {
    if (method === 'GET' && path === '/stats') required = 'accounts.view';
    else if (method === 'GET') required = 'invoices.view';
    else if (method === 'POST' && path === '/purchase') required = 'invoices.purchase';
    else if (method === 'POST' && path === '/sale') required = 'invoices.sale';
    else if (method === 'POST' && path === '/purchase-return') required = 'returns.purchase';
    else if (method === 'POST' && path === '/sale-return') required = 'returns.sale';
    else if (method === 'POST' && /\/payment$/.test(path)) required = 'invoices.view';
  } else if (base === 'stock') {
    if (path === '/inventory' && method === 'GET') required = 'inventory.view';
    else if (path === '/movements' && method === 'GET') required = 'movements.view';
    else if (path === '/adjust' && method === 'POST') required = 'inventory.adjust';
  } else if (base === 'warehouses') {
    if (path === '/' && method === 'GET') required = 'warehouses.view';
    else if (path === '/balances' || path === '/movements') required = 'warehouses.statement';
    else if (path === '/transfer' && method === 'POST') required = 'warehouses.transfer';
    else if (method === 'POST' || method === 'PUT' || method === 'DELETE') required = 'warehouses.manage';
  } else if (base === 'logs') {
    required = 'logs.view';
  } else if (base === 'pos') {
    if (path === '/sessions' && method === 'GET') required = 'pos.statement';
    else if (path.includes('/close')) required = 'pos.handover';
    else required = 'pos.use';
  } else if (base === 'users') {
    required = 'users.manage';
  } else if (base === 'settings') {
    required = 'settings.manage';
  }

  // مسارات غير مصنفة لا تُمنح صلاحية تلقائية للمستخدم العادي.
  if (!required) {
    return res.status(403).json({ message: 'لا توجد صلاحية للوصول إلى هذه العملية' });
  }

  if (req.user && req.user.role === 'admin' && required === 'inventory.adjust') return next();
  if (req.user && typeof req.user.hasPermission === 'function' && req.user.hasPermission(required)) {
    return next();
  }

  return res.status(403).json({ message: 'ليس لديك الصلاحية المطلوبة: ' + required });
};

module.exports = { protect, optionalProtect, requireSuperAdmin, tenantFilter, getCompanyId, authorizePermission };
