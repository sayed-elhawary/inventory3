const mongoose = require('mongoose');

const sequenceSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  scope: { type: String, required: true },
  year: { type: Number, required: true },
  value: { type: Number, default: 0 },
}, { timestamps: true });

sequenceSchema.index({ company: 1, scope: 1, year: 1 }, { unique: true });

/**
 * Atomic tenant/year sequence. `initialValue` seeds the counter from the
 * highest serial already present, so upgrading an existing database cannot
 * restart numbering at 1 and collide with historical records.
 */
sequenceSchema.statics.nextValue = async function (company, scope, year, initialValue = 0) {
  const filter = { company, scope, year };
  // One atomic pipeline update avoids count+1 races and also seeds counters
  // from the highest pre-existing serial during upgrades.
  const sequence = await this.findOneAndUpdate(
    filter,
    [{
      $set: {
        value: {
          $add: [
            { $max: [{ $ifNull: ['$value', 0] }, Math.max(0, Number(initialValue) || 0)] },
            1,
          ],
        },
      },
    }],
    { new: true, upsert: true, timestamps: false }
  );
  if (!sequence) throw new Error('تعذر إنشاء الرقم التسلسلي');
  return sequence.value;
};

module.exports = mongoose.model('Sequence', sequenceSchema);
