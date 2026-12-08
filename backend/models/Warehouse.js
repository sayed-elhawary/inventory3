const mongoose = require('mongoose');
const warehouseSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  name: { type: String, required: true, trim: true },
  code: { type: String, trim: true, uppercase: true, default: '' },
  address: { type: String, trim: true, default: '' },
  notes: { type: String, trim: true, default: '' },
  isDefault: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
warehouseSchema.index({ company: 1, name: 1 }, { unique: true });
warehouseSchema.index({ company: 1, isDefault: 1 });
module.exports = mongoose.model('Warehouse', warehouseSchema);
