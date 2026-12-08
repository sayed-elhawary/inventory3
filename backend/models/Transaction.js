const mongoose = require('mongoose');

/**
 * حركات كشف الحساب للعملاء والموردين
 * type:
 *   - debit  : عليه / علينا (فاتورة / شراء)
 *   - credit : تسديد / دفع
 *   - adjust : تسوية
 */
const transactionSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    partyType: {
      type: String,
      enum: ['client', 'supplier'],
      required: true,
    },
    partyId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: 'partyModel',
    },
    partyModel: {
      type: String,
      enum: ['Client', 'Supplier'],
      required: true,
    },
    type: {
      type: String,
      enum: ['debit', 'credit', 'adjust'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    reference: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

transactionSchema.index({ partyType: 1, partyId: 1, createdAt: -1 });
transactionSchema.index({ company: 1, createdAt: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
