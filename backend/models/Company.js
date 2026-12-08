const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'اسم الشركة مطلوب'],
      trim: true,
    },
    slug: {
      type: String,
      unique: true,
      trim: true,
      lowercase: true,
    },
    logo: {
      type: String,
      default: '',
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    address: {
      type: String,
      default: '',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // إعدادات إضافية لكل شركة
    settings: {
      type: Map,
      of: String,
      default: {},
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

// توليد slug تلقائي من الاسم إن لم يُمرَّر
companySchema.pre('validate', async function (next) {
  if (this.isNew && !this.slug) {
    const base = (this.name || 'company')
      .toString()
      .trim()
      .toLowerCase()
      .replace(/[^\w\u0600-\u06FF]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'company';
    let slug = base;
    let i = 1;
    while (await mongoose.model('Company').findOne({ slug })) {
      slug = `${base}-${i++}`;
    }
    this.slug = slug;
  }
  next();
});

module.exports = mongoose.model('Company', companySchema);
