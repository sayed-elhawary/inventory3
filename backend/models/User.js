const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ALL_PERMISSIONS = [
  'dashboard',
  'products.view', 'products.create', 'products.edit', 'products.delete',
  'clients.view', 'clients.create', 'clients.edit',
  'suppliers.view', 'suppliers.create', 'suppliers.edit',
  'invoices.purchase', 'invoices.sale', 'invoices.view',
  'returns.purchase', 'returns.sale',
  'inventory.view', 'movements.view', 'inventory.adjust',
  'warehouses.view', 'warehouses.manage', 'warehouses.transfer', 'warehouses.statement', 'logs.view',
  'pos.use', 'pos.handover', 'pos.statement',
  'accounts.view',
  'shortages.view', 'settings.manage',
  'users.manage',
];

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'اسم المستخدم مطلوب'],
      unique: true,
      trim: true,
      minlength: 3,
    },
    password: {
      type: String,
      required: [true, 'كلمة المرور مطلوبة'],
      minlength: 12,
    },
    name: {
      type: String,
      default: 'مستخدم',
    },
    role: {
      type: String,
      // superadmin = صاحب النظام (بدون شركة)
      // admin = مدير شركة
      // user = مستخدم عادي داخل الشركة
      enum: ['superadmin', 'admin', 'user'],
      default: 'user',
    },
    // null فقط للـ superadmin
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    permissions: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.hasPermission = function (perm) {
  if (this.role === 'superadmin') return true;
  return this.permissions && this.permissions.includes(perm);
};

module.exports = mongoose.model('User', userSchema);
module.exports.ALL_PERMISSIONS = ALL_PERMISSIONS;
