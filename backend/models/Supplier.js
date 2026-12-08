const mongoose = require('mongoose');
const Sequence = require('./Sequence');

const supplierSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    serialNumber: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: [true, 'اسم المورد مطلوب'],
      trim: true,
    },
    phone: {
      type: String,
      required: [true, 'رقم التليفون مطلوب'],
      trim: true,
    },
    phone2: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    // الرصيد الحالي (موجب = علينا فلوس للمورد)
    currentBalance: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

supplierSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

supplierSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const fullYear = new Date().getFullYear();
    const year = String(fullYear).slice(-2);
    const prefixText = `SP-${year}-`;
    const pattern = new RegExp(`^${prefixText}([0-9]+)$`);
    const last = await mongoose.model('Supplier').findOne({ company: this.company, serialNumber: { $regex: pattern } }).sort({ serialNumber: -1 }).select('serialNumber').lean();
    const initial = last ? Number(last.serialNumber.match(pattern)?.[1] || 0) : 0;
    const value = await Sequence.nextValue(this.company, 'supplier', fullYear, initial);
    this.serialNumber = `${prefixText}${String(value).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Supplier', supplierSchema);
