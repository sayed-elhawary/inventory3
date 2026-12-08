const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const Company = require('../models/Company');
const User = require('../models/User');
const { ALL_PERMISSIONS } = require('../models/User');
const { protect, requireSuperAdmin } = require('../middleware/auth');
const transactional = require('../middleware/transaction');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    cb(null, `company-${Date.now()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      ['image/jpeg','image/png','image/webp'].includes(file.mimetype) &&
      /\.(jpe?g|png|webp)$/i.test(file.originalname)
    ) {
      cb(null, true);
    } else cb(new Error('صورة فقط'));
  },
});

router.use(protect);
router.use(requireSuperAdmin);

// قائمة كل الشركات
router.get('/', async (req, res) => {
  try {
    const companies = await Company.find().sort({ createdAt: -1 }).lean();
    // عدد المستخدمين لكل شركة
    const withCounts = await Promise.all(
      companies.map(async (c) => {
        const usersCount = await User.countDocuments({ company: c._id });
        return { ...c, usersCount };
      })
    );
    res.json(withCounts);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// تفاصيل شركة + مستخدميها
router.get('/:id', async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ message: 'الشركة غير موجودة' });
    const users = await User.find({ company: company._id }).select('-password').sort({ createdAt: -1 });
    res.json({ company, users });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

/**
 * إنشاء شركة جديدة + مستخدم مدير لها
 * body: {
 *   name, phone?, address?,
 *   adminUsername, adminPassword, adminName?
 * }
 */
router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('اسم الشركة مطلوب'),
    body('adminUsername').trim().isLength({ min: 3 }).withMessage('اسم مستخدم المدير 3 أحرف على الأقل'),
    body('adminPassword').isLength({ min: 12 }).withMessage('كلمة مرور المدير 12 حرفاً على الأقل'),
  ],
  transactional(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
      const { name, phone, address, adminUsername, adminPassword, adminName, slug } = req.body;

      if (await User.findOne({ username: adminUsername })) {
        return res.status(400).json({ message: 'اسم مستخدم المدير موجود مسبقاً' });
      }

      const company = await Company.create({
        name: name.trim(),
        slug: slug || undefined,
        phone: phone || '',
        address: address || '',
        createdBy: req.user._id,
      });

      const admin = await User.create({
        username: adminUsername.trim(),
        password: adminPassword,
        name: adminName || 'مدير الشركة',
        role: 'admin',
        company: company._id,
        permissions: ALL_PERMISSIONS,
      });

      const adminObj = admin.toObject();
      delete adminObj.password;

      res.status(201).json({
        company,
        admin: adminObj,
        message: 'تم إنشاء الشركة ومديرها بنجاح',
      });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  })
);

// تعديل بيانات الشركة
router.put('/:id', async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ message: 'الشركة غير موجودة' });

    const { name, phone, address, isActive, slug } = req.body;
    if (name !== undefined) company.name = name.trim();
    if (phone !== undefined) company.phone = phone;
    if (address !== undefined) company.address = address;
    if (isActive !== undefined) company.isActive = isActive;
    if (slug !== undefined) company.slug = slug.trim().toLowerCase();

    await company.save();
    res.json(company);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// رفع لوجو الشركة
router.post('/:id/logo', upload.single('logo'), async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ message: 'الشركة غير موجودة' });
    if (!req.file) return res.status(400).json({ message: 'ارفع صورة' });

    company.logo = req.file.filename;
    await company.save();
    res.json({ company, logo: '/uploads/' + req.file.filename });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

/**
 * إضافة مستخدم لشركة معينة (من لوحة السوبر أدمن)
 */
router.post(
  '/:id/users',
  [
    body('username').trim().isLength({ min: 3 }),
    body('password').isLength({ min: 12 }),
  ],
  transactional(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    try {
      const company = await Company.findById(req.params.id);
      if (!company) return res.status(404).json({ message: 'الشركة غير موجودة' });

      const { username, password, name, role, permissions } = req.body;
      if (await User.findOne({ username })) {
        return res.status(400).json({ message: 'اسم المستخدم موجود مسبقاً' });
      }

      const user = await User.create({
        username: username.trim(),
        password,
        name: name || username,
        role: role === 'admin' ? 'admin' : 'user',
        company: company._id,
        permissions: Array.isArray(permissions) ? permissions.filter((p) => ALL_PERMISSIONS.includes(p)) : (role === 'admin' ? ALL_PERMISSIONS : []),
      });

      const obj = user.toObject();
      delete obj.password;
      res.status(201).json(obj);
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  })
);

// تعطيل/تفعيل شركة
router.patch('/:id/toggle', async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ message: 'الشركة غير موجودة' });
    company.isActive = !company.isActive;
    await company.save();
    res.json(company);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
