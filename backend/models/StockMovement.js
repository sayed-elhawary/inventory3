const mongoose = require('mongoose');

const stockMovementSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    fromWarehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    toWarehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    productName: String,
    productSerial: String,
    type: {
      type: String,
      enum: ['purchase', 'sale', 'purchase_return', 'sale_return', 'adjust', 'opening', 'transfer_in', 'transfer_out'],
      required: true,
    },
    quantity: { type: Number, required: true },
    balanceAfter: { type: Number, default: 0 },
    reference: { type: String, default: '' },
    note: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ company: 1, createdAt: -1 });

module.exports = mongoose.model('StockMovement', stockMovementSchema);
