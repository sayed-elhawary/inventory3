const mongoose = require('mongoose');
const Sequence = require('./Sequence');

/* ============================================================
 * مخطط الوحدة الواحدة:
 *   factor = كام وحدة أساسية في الوحدة دي (لازم >= 1)
 *   الوحدة الأساسية دايماً factor = 1 و isBase = true
 *   مثال:  قطعة (أساسية) factor=1
 *          شريط = 10 قطع => factor=10
 *          علبة = 20 شريط = 200 قطعة => factor=200
 *          كرتونة = 10 علب = 2000 قطعة => factor=2000
 * ============================================================ */
const unitSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },              // قطعة / شريط / علبة / كرتونة
    factor: { type: Number, required: true, min: 1 },                 // كام وحدة أساسية في الوحدة دي
    barcode: { type: String, trim: true, default: '' },               // باركود خاص بالوحدة (اختياري)
    sellingPrice: { type: Number, min: 0, default: null },            // سعر بيع الوحدة (اختياري)
    purchasePrice: { type: Number, min: 0, default: null },           // سعر شراء الوحدة (اختياري)
    isBase: { type: Boolean, default: false },                        // هل دي الوحدة الأساسية؟
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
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
      required: [true, 'اسم الصنف مطلوب'],
      trim: true,
    },
    // نوع التعبئة = اسم الوحدة الأساسية (اللي المخزون بيتحسب بيها)
    packagingType: {
      type: String,
      required: [true, 'نوع التعبئة مطلوب'],
      trim: true,
    },
    // الوحدة الأساسية (اسمها لازم يطابق packagingType) — بنخزنها صراحة للوضوح
    baseUnit: {
      type: String,
      trim: true,
      default: '',
    },
    // الوحدات: أول عنصر دايماً الأساسية (factor=1, isBase=true)
    units: {
      type: [unitSchema],
      default: function () {
        return this.packagingType
          ? [{ name: this.packagingType, factor: 1, isBase: true }]
          : [];
      },
    },
    openingBalance: {
      type: Number,
      required: [true, 'الرصيد الافتتاحي مطلوب'],
      min: 0,
      default: 0,
    },
    // الرصيد الحالي دايماً بالوحدة الأساسية
    currentBalance: {
      type: Number,
      default: 0,
    },
    // أرصدة مستقلة لكل مخزن، والكمية دائماً بالوحدة الأساسية للصنف.
    warehouseBalances: [{
      warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
      quantity: { type: Number, default: 0, min: 0 },
    }],
    // سعر شراء/بيع الوحدة الأساسية (للتوافق مع الكود القديم)
    purchasePrice: {
      type: Number,
      required: [true, 'سعر الشراء مطلوب'],
      min: 0,
    },
    sellingPrice: {
      type: Number,
      required: [true, 'سعر البيع مطلوب'],
      min: 0,
    },
    barcode: {
      type: String,
      trim: true,
      default: '',
    },
    images: [
      {
        type: String,
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

// الرقم المسلسل فريد داخل الشركة فقط
productSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

/* ============================================================
 *  Pre-validate: تنظيف + ضمان سلامة الوحدات
 * ============================================================ */
productSchema.pre('validate', async function (next) {
  // 1) توليد الرقم المسلسل عند الإنشاء
  if (this.isNew && !this.serialNumber) {
    const fullYear = new Date().getFullYear();
    const year = String(fullYear).slice(-2);
    const prefixText = `WH-${year}-`;
    const pattern = new RegExp(`^${prefixText}([0-9]+)$`);
    const last = await mongoose
      .model('Product')
      .findOne({ company: this.company, serialNumber: { $regex: pattern } })
      .sort({ serialNumber: -1 })
      .select('serialNumber')
      .lean();
    const initial = last ? Number(last.serialNumber.match(pattern)?.[1] || 0) : 0;
    const value = await Sequence.nextValue(this.company, 'product', fullYear, initial);
    this.serialNumber = `${prefixText}${String(value).padStart(5, '0')}`;
  }

  // 2) لو مفيش وحدات، ننشئ الأساسية من packagingType
  if (!Array.isArray(this.units) || this.units.length === 0) {
    this.units = [{ name: this.packagingType || 'وحدة', factor: 1, isBase: true }];
  }

  // 3) تنظيف الوحدات + تحويل الأنواع
  this.units = this.units
    .filter((u) => u && String(u.name || '').trim())
    .map((u) => ({
      name: String(u.name).trim(),
      factor: Number(u.factor),
      barcode: u.barcode ? String(u.barcode).trim() : '',
      sellingPrice:
        u.sellingPrice !== undefined && u.sellingPrice !== null && u.sellingPrice !== ''
          ? Number(u.sellingPrice)
          : null,
      purchasePrice:
        u.purchasePrice !== undefined && u.purchasePrice !== null && u.purchasePrice !== ''
          ? Number(u.purchasePrice)
          : null,
      isBase: false,
    }));

  // 4) ضمان وجود وحدة أساسية واحدة فقط (factor = 1)
  //    نفضّل الوحدة اللي اسمها = packagingType
  let base = this.units.find(
    (u) => String(u.name) === String(this.packagingType) && Number(u.factor) === 1
  );
  if (!base) {
    // لو فيه وحدة factor=1 بس باسم مختلف، نعمل rename
    base = this.units.find((u) => Number(u.factor) === 1);
    if (base) {
      base.name = this.packagingType || base.name;
    } else {
      // مفيش أساسية خالص -> نضيف واحدة
      this.units.unshift({
        name: this.packagingType || 'وحدة',
        factor: 1,
        barcode: '',
        sellingPrice: null,
        purchasePrice: null,
        isBase: true,
      });
      base = this.units[0];
    }
  }

  // 5) نمسح isBase من الكل ونخليها على الأساسية بس، ونجبر factor=1
  this.units.forEach((u) => { u.isBase = false; });
  base.factor = 1;
  base.isBase = true;

  // 6) منع تكرار الأسماء + التحقق من صحة factor
  const names = new Set();
  for (const unit of this.units) {
    if (!unit.name) {
      this.invalidate('units', 'اسم الوحدة مطلوب');
      return next();
    }
    if (!Number.isFinite(unit.factor) || unit.factor <= 0) {
      this.invalidate('units', 'معامل الوحدة يجب أن يكون رقماً أكبر من صفر');
      return next();
    }
    if (names.has(unit.name)) {
      this.invalidate('units', 'يوجد اسم وحدة مكرر');
      return next();
    }
    names.add(unit.name);
  }

  // 7) ترتيب الوحدات تصاعدياً حسب factor (الأساسية أولاً)
  this.units.sort((a, b) => Number(a.factor) - Number(b.factor));

  // 8) تحديث baseUnit
  this.baseUnit = this.units.find((u) => u.isBase)?.name || this.packagingType;

  // 9) عند الإنشاء: الرصيد الحالي = الافتتاحي
  if (this.isNew) {
    this.currentBalance = Number(this.openingBalance) || 0;
  }

  next();
});

/* ============================================================
 *  Methods مساعدة للتحويل بين الوحدات (تستخدمها الفواتير/المخزون)
 * ============================================================ */

// إيجاد وحدة بالاسم
productSchema.methods.findUnit = function (unitName) {
  if (!unitName) return this.units.find((u) => u.isBase) || this.units[0];
  return this.units.find((u) => String(u.name) === String(unitName));
};

// تحويل كمية بوحدة معينة إلى الوحدة الأساسية
productSchema.methods.toBaseQty = function (qty, unitName) {
  const unit = this.findUnit(unitName);
  if (!unit) throw new Error(`الوحدة "${unitName}" غير معروفة لهذا الصنف`);
  return Number(qty) * Number(unit.factor);
};

// تحويل كمية من الأساسية إلى وحدة معينة
productSchema.methods.fromBaseQty = function (baseQty, unitName) {
  const unit = this.findUnit(unitName);
  if (!unit) throw new Error(`الوحدة "${unitName}" غير معروفة لهذا الصنف`);
  return Number(baseQty) / Number(unit.factor);
};

// سعر بيع الوحدة (لو مش محدد، نرجّع سعر الأساسية * factor)
productSchema.methods.getSellingPrice = function (unitName) {
  const unit = this.findUnit(unitName);
  if (!unit) return Number(this.sellingPrice) || 0;
  if (unit.sellingPrice !== null && unit.sellingPrice !== undefined) {
    return Number(unit.sellingPrice);
  }
  return (Number(this.sellingPrice) || 0) * Number(unit.factor);
};

// سعر شراء الوحدة
productSchema.methods.getPurchasePrice = function (unitName) {
  const unit = this.findUnit(unitName);
  if (!unit) return Number(this.purchasePrice) || 0;
  if (unit.purchasePrice !== null && unit.purchasePrice !== undefined) {
    return Number(unit.purchasePrice);
  }
  return (Number(this.purchasePrice) || 0) * Number(unit.factor);
};

// الوحدة الأساسية
productSchema.methods.getBaseUnit = function () {
  return this.units.find((u) => u.isBase) || this.units[0];
};

// وصف نصي للوحدات (للعرض)
// مثال: "قطعة (أساسية) • شريط = 10 قطعة • علبة = 20 شريط (200 قطعة) • كرتونة = 10 علبة (2000 قطعة)"
productSchema.methods.unitsSummary = function () {
  const base = this.getBaseUnit();
  if (!base) return '';
  const baseFactor = Number(base.factor) || 1;
  return this.units
    .filter((u) => !u.isBase)
    .sort((a, b) => Number(a.factor) - Number(b.factor))
    .map((u) => {
      const f = Number(u.factor);
      if (f === baseFactor) return u.name;
      // لو factor من مضاعفات وحدة أكبر، نعرضها كنسبة للوحدة الأكبر
      const bigger = this.units
        .filter((x) => Number(x.factor) > baseFactor && Number(x.factor) < f)
        .sort((a, b) => Number(b.factor) - Number(a.factor))[0];
      if (bigger && f % Number(bigger.factor) === 0) {
        const count = f / Number(bigger.factor);
        return `${u.name} = ${count} ${bigger.name} (${f} ${base.name})`;
      }
      return `${u.name} = ${f} ${base.name}`;
    })
    .join(' • ');
};

module.exports = mongoose.model('Product', productSchema);
