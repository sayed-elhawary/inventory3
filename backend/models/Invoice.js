const mongoose = require('mongoose');
const Sequence = require('./Sequence');

const invoiceItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  productSerial: { type: String, default: '' },
  barcode: { type: String, default: '' },
  // quantity = الكمية المحولة لوحدة التعبئة الأساسية (للمخزون والتكلفة)
  quantity: { type: Number, required: true, min: 0.000001 },
  enteredQuantity: { type: Number, default: 0, min: 0 },
  unitName: { type: String, default: '' },
  unitFactor: { type: Number, default: 1, min: 0.000001 },
  unitPrice: { type: Number, required: true, min: 0 },
  costPrice: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
});

const invoiceSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    serialNumber: { type: String, required: true },
    type: { type: String, enum: ['purchase', 'sale'], required: true },
    isReturn: { type: Boolean, default: false, index: true },
    returnType: { type: String, enum: ['purchase_return', 'sale_return', null], default: null },

    // ربط المرتجع بالفاتورة الأصلية (لو الفاتورة دي مرتجع)
    originalInvoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
      index: true,
    },

    // ربط الفاتورة بجلسة POS المفتوحة (لو موجودة) — أساسي لحساب الدرج بدقة
    posSession: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PosSession',
      default: null,
      index: true,
    },

    warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    customerName: { type: String, default: '' },

    items: [invoiceItemSchema],

    subtotal: { type: Number, required: true, default: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, default: 0 },

    paidAmount: { type: Number, default: 0, min: 0 },
    refundAmount: { type: Number, default: 0, min: 0 },
    remainingAmount: { type: Number, default: 0 },

    paymentStatus: {
      type: String,
      enum: ['paid', 'partial', 'unpaid'],
      default: 'unpaid',
    },

    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

invoiceSchema.index({ company: 1, serialNumber: 1 }, { unique: true });
invoiceSchema.index({ company: 1, posSession: 1, type: 1, isReturn: 1 });
invoiceSchema.index({ company: 1, originalInvoice: 1, isReturn: 1 });

invoiceSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const prefix = this.type === 'purchase' ? 'PUR' : 'SAL';
    const fullYear = new Date().getFullYear();
    const year = String(fullYear).slice(-2);
    const scope = `invoice:${this.type}`;
    const prefixText = `${prefix}-${year}-`;
    const pattern = new RegExp(`^${prefixText}([0-9]+)$`);
    const last = await mongoose.model('Invoice').findOne({ company: this.company, serialNumber: { $regex: pattern } }).sort({ serialNumber: -1 }).select('serialNumber').lean();
    const initial = last ? Number(last.serialNumber.match(pattern)?.[1] || 0) : 0;
    const value = await Sequence.nextValue(this.company, scope, fullYear, initial);
    this.serialNumber = `${prefixText}${String(value).padStart(5, '0')}`;
  }

  this.subtotal = this.items.reduce((s, i) => s + (i.total || 0), 0);
  this.total = Math.max(0, this.subtotal - (this.discount || 0));
  if (this.isReturn) {
    this.remainingAmount = 0;
    this.paymentStatus = 'paid';
  } else {
    this.remainingAmount = Math.max(0, this.total - (this.paidAmount || 0));
    if (this.paidAmount <= 0) this.paymentStatus = 'unpaid';
    else if (this.paidAmount >= this.total) this.paymentStatus = 'paid';
    else this.paymentStatus = 'partial';
  }

  next();
});

module.exports = mongoose.model('Invoice', invoiceSchema);
