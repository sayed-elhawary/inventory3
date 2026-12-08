const mongoose = require('mongoose');
const Sequence = require('./Sequence');

const clientSchema = new mongoose.Schema(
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
      required: [true, 'اسم العميل مطلوب'],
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
    invoiceLimit: {
      type: Number,
      required: [true, 'حد الفواتير مطلوب'],
      min: 0,
      default: 0,
    },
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

clientSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

clientSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const fullYear = new Date().getFullYear();
    const year = String(fullYear).slice(-2);
    const prefixText = `CL-${year}-`;
    const pattern = new RegExp(`^${prefixText}([0-9]+)$`);
    const last = await mongoose.model('Client').findOne({ company: this.company, serialNumber: { $regex: pattern } }).sort({ serialNumber: -1 }).select('serialNumber').lean();
    const initial = last ? Number(last.serialNumber.match(pattern)?.[1] || 0) : 0;
    const value = await Sequence.nextValue(this.company, 'client', fullYear, initial);
    this.serialNumber = `${prefixText}${String(value).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Client', clientSchema);
