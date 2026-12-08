const mongoose = require('mongoose');
const Sequence = require('./Sequence');

const posSessionSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    serialNumber: { type: String, required: true },
    openedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    openingCash: { type: Number, default: 0 },
    closingCash: { type: Number, default: 0 },
    expectedCash: { type: Number, default: 0 },
    difference: { type: Number, default: 0 },
    totalSales: { type: Number, default: 0 },
    totalCashSales: { type: Number, default: 0 },
    salesCount: { type: Number, default: 0 },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    notes: { type: String, default: '' },
    openedAt: { type: Date, default: Date.now },
    closedAt: { type: Date },
  },
  { timestamps: true }
);

posSessionSchema.index({ company: 1, serialNumber: 1 }, { unique: true });
posSessionSchema.index({ company: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'open' } });

posSessionSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const fullYear = new Date().getFullYear();
    const year = String(fullYear).slice(-2);
    const prefixText = `POS-${year}-`;
    const pattern = new RegExp(`^${prefixText}([0-9]+)$`);
    const last = await mongoose.model('PosSession').findOne({ company: this.company, serialNumber: { $regex: pattern } }).sort({ serialNumber: -1 }).select('serialNumber').lean();
    const initial = last ? Number(last.serialNumber.match(pattern)?.[1] || 0) : 0;
    const value = await Sequence.nextValue(this.company, 'pos', fullYear, initial);
    this.serialNumber = `${prefixText}${String(value).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('PosSession', posSessionSchema);
