const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const mongoose = require('mongoose');
const { protect, optionalProtect, getCompanyId, authorizePermission } = require('../middleware/auth');
const Company = require('../models/Company');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    cb(null, `company-${req.user?._id || 'public'}-${Date.now()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg','image/png','image/webp'].includes(file.mimetype) && /\.(jpe?g|png|webp)$/i.test(file.originalname)) {
      cb(null, true);
    } else cb(new Error('صورة فقط'));
  },
});

// Memory upload for backup restore (JSON)
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

// Public default branding; authenticated company users receive their own tenant branding.
router.get('/', optionalProtect, async (req, res) => {
  try {
    if (req.user && req.user.company) {
      const company = await Company.findById(req.user.company._id || req.user.company).select('name logo');
      if (company) return res.json({ companyName: company.name, logo: company.logo ? '/uploads/' + company.logo : null });
    }
    const logoFile = process.env.COMPANY_LOGO || findLogoFile();
    return res.json({ companyName: process.env.COMPANY_NAME || 'مخزني', logo: logoFile ? '/uploads/' + logoFile : null });
  } catch (e) { return res.status(500).json({ message: 'تعذر تحميل إعدادات الشركة' }); }
});

function findLogoFile() {
  if (!fs.existsSync(uploadDir)) return null;
  return fs.readdirSync(uploadDir).find((f) => f.startsWith('company-logo')) || null;
}

// Update only the authenticated tenant's company profile.
router.put('/company', protect, authorizePermission, async (req, res) => {
  try {
    const companyId = getCompanyId(req);
    if (!companyId || req.user.role === 'superadmin') return res.status(403).json({ message: 'يجب الدخول بحساب تابع لشركة' });
    const companyName = String(req.body.companyName || '').trim();
    if (!companyName || companyName.length > 120) return res.status(400).json({ message: 'اسم الشركة مطلوب وبحد أقصى 120 حرفاً' });
    const company = await Company.findByIdAndUpdate(companyId, { $set: { name: companyName } }, { new: true, runValidators: true }).select('name logo');
    if (!company) return res.status(404).json({ message: 'الشركة غير موجودة' });
    res.json({ companyName: company.name, logo: company.logo ? '/uploads/' + company.logo : null });
  } catch (e) { res.status(500).json({ message: 'تعذر تحديث بيانات الشركة' }); }
});

// Company logo is stored on the tenant record, not in process-wide environment settings.
router.post('/logo', protect, authorizePermission, upload.single('logo'), async (req, res) => {
  try {
    const companyId = getCompanyId(req);
    if (!companyId || req.user.role === 'superadmin') return res.status(403).json({ message: 'يجب الدخول بحساب تابع لشركة' });
    if (!req.file) return res.status(400).json({ message: 'ارفع صورة PNG أو JPG أو WEBP' });
    const company = await Company.findByIdAndUpdate(companyId, { $set: { logo: req.file.filename } }, { new: true }).select('name logo');
    if (!company) return res.status(404).json({ message: 'الشركة غير موجودة' });
    res.json({ companyName: company.name, logo: '/uploads/' + company.logo });
  } catch (e) { res.status(500).json({ message: 'تعذر تحديث شعار الشركة' }); }
});

// ——— Backup / Restore / Wipe ———

const COLLECTION_MODELS = {
  users: require('../models/User'),
  products: require('../models/Product'),
  clients: require('../models/Client'),
  suppliers: require('../models/Supplier'),
  invoices: require('../models/Invoice'),
  transactions: require('../models/Transaction'),
  stockmovements: require('../models/StockMovement'),
  possessions: require('../models/PosSession'),
};

// Download full backup as JSON
router.get('/backup', protect, authorizePermission, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'للمدير فقط' });
    }
    const data = {
      meta: {
        version: 2,
        exportedAt: new Date().toISOString(),
        companyId: String(getCompanyId(req)),
        companyName: (await Company.findById(getCompanyId(req)).select('name').lean())?.name || 'مخزني',
      },
      collections: {},
    };

    for (const [name, Model] of Object.entries(COLLECTION_MODELS)) {
      let q = {};
      if (name !== 'users' && req.user.role !== 'superadmin') {
        q = { company: getCompanyId(req) };
      } else if (name === 'users' && req.user.role !== 'superadmin') {
        q = { company: getCompanyId(req) };
      }
      const docs = await Model.find(q).lean();
      data.collections[name] = docs;
    }

    const filename = `backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(data, null, 2));
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: e.message || 'فشل النسخ الاحتياطي' });
  }
});

// Restore is deliberately tenant-scoped. A company administrator can never
// delete or import records belonging to another tenant.
router.post('/restore', protect, authorizePermission, memoryUpload.single('backup'), async (req, res) => {
  try {
    if (req.user.role !== 'admin' || !getCompanyId(req)) {
      return res.status(403).json({ message: 'استعادة النسخ متاحة لمدير الشركة فقط' });
    }
    if (!req.file) return res.status(400).json({ message: 'ارفع ملف النسخة الاحتياطية' });

    let payload;
    try { payload = JSON.parse(req.file.buffer.toString('utf8')); }
    catch { return res.status(400).json({ message: 'ملف غير صالح — يجب أن يكون JSON' }); }
    if (!payload || !payload.collections || typeof payload.collections !== 'object' || Array.isArray(payload.collections)) {
      return res.status(400).json({ message: 'صيغة النسخة الاحتياطية غير معروفة' });
    }

    const companyId = new mongoose.Types.ObjectId(getCompanyId(req));
    if (payload.meta?.companyId && String(payload.meta.companyId) !== String(companyId)) {
      return res.status(403).json({ message: 'هذه النسخة الاحتياطية تابعة لشركة أخرى' });
    }
    for (const name of Object.keys(COLLECTION_MODELS)) {
      if (!Array.isArray(payload.collections[name])) return res.status(400).json({ message: `النسخة غير مكتملة: المجموعة ${name} مفقودة أو غير صالحة` });
    }
    const summary = {};
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        for (const [name, Model] of Object.entries(COLLECTION_MODELS)) {
          if (!Object.prototype.hasOwnProperty.call(payload.collections, name)) continue;
          const docs = payload.collections[name];
          if (!Array.isArray(docs)) throw new Error(`بيانات المجموعة ${name} غير صالحة`);
          // Never accept a cross-company document in a tenant restore.
          for (const doc of docs) {
            if (!doc || !doc.company || String(doc.company) !== String(companyId)) {
              throw new Error(`النسخة تحتوي على سجل لا يتبع الشركة الحالية داخل ${name}`);
            }
          }
          await Model.deleteMany({ company: companyId }).session(session);
          if (docs.length) await Model.insertMany(docs, { ordered: true, session });
          summary[name] = docs.length;
        }
      });
    } finally { await session.endSession(); }

    res.json({ message: 'تمت الاستعادة داخل الشركة الحالية فقط', summary, exportedAt: payload.meta?.exportedAt || null });
  } catch (e) {
    console.error('Tenant restore failed:', e);
    res.status(400).json({ message: e.message || 'فشل الاستعادة' });
  }
});

// Wipe only the authenticated company's data. This endpoint is intentionally
// unavailable to superadmins and never performs an unfiltered deleteMany.
router.post('/wipe', protect, authorizePermission, async (req, res) => {
  try {
    if (req.user.role !== 'admin' || !getCompanyId(req)) {
      return res.status(403).json({ message: 'الحذف متاح لمدير الشركة فقط' });
    }
    if (req.body.confirm !== 'DELETE_COMPANY_DATA') {
      return res.status(400).json({ message: 'للتأكيد أرسل confirm: "DELETE_COMPANY_DATA"' });
    }

    const companyId = new mongoose.Types.ObjectId(getCompanyId(req));
    const keepUsers = req.body.keepUsers !== false;
    const summary = {};
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        for (const [name, Model] of Object.entries(COLLECTION_MODELS)) {
          if (keepUsers && name === 'users') { summary[name] = 'تم الإبقاء على المستخدمين'; continue; }
          const result = await Model.deleteMany({ company: companyId }, { session });
          summary[name] = result.deletedCount;
        }
      });
    } finally { await session.endSession(); }
    res.json({ message: 'تم حذف بيانات الشركة الحالية فقط', summary });
  } catch (e) {
    console.error('Tenant wipe failed:', e);
    res.status(500).json({ message: e.message || 'فشل الحذف' });
  }
});

module.exports = router;
