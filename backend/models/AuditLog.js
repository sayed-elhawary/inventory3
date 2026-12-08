const mongoose = require('mongoose');
const auditLogSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  userName: { type: String, default: '' },
  action: { type: String, required: true },
  method: { type: String, default: '' },
  path: { type: String, default: '' },
  description: { type: String, default: '' },
  details: { type: mongoose.Schema.Types.Mixed, default: {} },
  ip: { type: String, default: '' },
}, { timestamps: true });
auditLogSchema.index({ company:  1, createdAt: -1 });
module.exports = mongoose.model('AuditLog', auditLogSchema);
