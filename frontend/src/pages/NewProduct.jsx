import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import {
  PackagePlus,
  Upload,
  X,
  ScanBarcode,
  ChevronDown,
  Plus,
  Trash2,
  Layers,
  ArrowLeft,
} from 'lucide-react';
import toast from 'react-hot-toast';

const PACKAGING_OPTIONS = [
  'قطعة',
  'شريط',
  'علبة',
  'كرتونة',
  'كيس',
  'زجاجة',
  'متر',
  'كيلو',
  'لتر',
  'صندوق',
  'شوال',
];

/* ============================================================
 *  مكوّن اختيار اسم الوحدة (قائمة + إدخال مخصص)
 * ============================================================ */
function UnitNamePicker({ value, onChange, placeholder = 'اختر الوحدة...' }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);

  if (custom) {
    return (
      <div className="flex gap-2">
        <input
          className="input flex-1"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="اكتب اسم الوحدة..."
          autoFocus
        />
        <button
          type="button"
          className="btn-secondary px-3"
          onClick={() => {
            setCustom(false);
            onChange('');
          }}
        >
          اختيار
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="input flex items-center justify-between text-right"
      >
        <span className={value ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400'}>
          {value || placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-56 overflow-y-auto">
          {PACKAGING_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChange(opt);
                setOpen(false);
              }}
              className="w-full text-right px-4 py-2.5 text-sm hover:bg-primary-50 dark:hover:bg-primary-900/30 hover:text-primary-700 dark:hover:text-primary-300 transition-colors"
            >
              {opt}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setCustom(true);
              setOpen(false);
              onChange('');
            }}
            className="w-full text-right px-4 py-2.5 text-sm text-primary-600 dark:text-primary-400 font-medium border-t border-slate-100 dark:border-slate-700 hover:bg-primary-50 dark:hover:bg-primary-900/30"
          >
            + كتابة اسم مخصص
          </button>
        </div>
      )}
    </div>
  );
}

/* ============================================================
 *  الصفحة
 * ============================================================ */
const NewProduct = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const barcodeRef = useRef(null);

  const [form, setForm] = useState({
    name: '',
    baseUnit: 'قطعة', // الوحدة الأساسية
    openingBalance: '',
    purchasePrice: '',
    sellingPrice: '',
    barcode: '',
  });

  // سلسلة الوحدات الأكبر من الأساسية، كل عنصر:
  // { id, name, qtyInPrev, barcode, sellingPrice, purchasePrice }
  // qtyInPrev = كام من الوحدة اللي تحتها في السلسلة
  const [chain, setChain] = useState([
    { id: crypto.randomUUID?.() || String(Date.now()), name: '', qtyInPrev: '', barcode: '', sellingPrice: '', purchasePrice: '' },
  ]);

  const [images, setImages] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [loading, setLoading] = useState(false);

  /* ---------- helpers ---------- */
  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const updateChainItem = (id, field, value) => {
    setChain((prev) => prev.map((it) => (it.id === id ? { ...it, [field]: value } : it)));
  };

  const addChainItem = () => {
    setChain((prev) => [
      ...prev,
      { id: crypto.randomUUID?.() || String(Date.now() + Math.random()), name: '', qtyInPrev: '', barcode: '', sellingPrice: '', purchasePrice: '' },
    ]);
  };

  const removeChainItem = (id) => {
    setChain((prev) => prev.filter((it) => it.id !== id));
  };

  /* ---------- حساب factor لكل وحدة بالنسبة للأساسية ---------- */
  // نحسب factor تراكمي: كل وحدة factor = qtyInPrev * factor اللي تحتها
  // الأساسية دايماً factor = 1
  const computedChain = useMemo(() => {
    let acc = 1;
    return chain
      .filter((it) => it.name.trim() && Number(it.qtyInPrev) > 0)
      .map((it) => {
        acc = acc * Number(it.qtyInPrev);
        return { ...it, factor: acc };
      });
  }, [chain]);

  /* ---------- التحقق ---------- */
  const validate = () => {
    if (!form.name.trim()) return 'اسم الصنف مطلوب';
    if (!form.baseUnit.trim()) return 'اختر الوحدة الأساسية';

    const names = new Set([form.baseUnit.trim()]);
    for (const it of computedChain) {
      if (names.has(it.name.trim())) return `اسم الوحدة "${it.name}" مكرر`;
      names.add(it.name.trim());
    }

    // لو فيه صف في السلسلة فيه اسم بس من غير كمية (أو العكس)
    for (const it of chain) {
      const hasName = it.name.trim().length > 0;
      const hasQty = Number(it.qtyInPrev) > 0;
      if (hasName !== hasQty) {
        return `أكمل بيانات الوحدة "${it.name || 'بدون اسم'}" (الاسم والكمية مطلوبين معاً)`;
      }
    }
    return null;
  };

  /* ---------- رفع الصور ---------- */
  const handleImages = (e) => {
    const files = Array.from(e.target.files || []);
    if (images.length + files.length > 5) {
      toast.error('الحد الأقصى 5 صور');
      return;
    }
    const newPreviews = files.map((f) => URL.createObjectURL(f));
    setImages((prev) => [...prev, ...files]);
    setPreviews((prev) => [...prev, ...newPreviews]);
  };

  const removeImage = (index) => {
    URL.revokeObjectURL(previews[index]);
    setImages((prev) => prev.filter((_, i) => i !== index));
    setPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  /* ---------- الإرسال ---------- */
  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }

    setLoading(true);
    try {
      const base = form.baseUnit.trim();

      // الوحدة الأساسية أولاً (factor = 1)
      const units = [
        {
          name: base,
          factor: 1,
          barcode: form.barcode.trim(),
          sellingPrice: form.sellingPrice !== '' ? Number(form.sellingPrice) : null,
          purchasePrice: form.purchasePrice !== '' ? Number(form.purchasePrice) : null,
          isBase: true,
        },
        ...computedChain.map((it) => ({
          name: it.name.trim(),
          factor: Number(it.factor),
          barcode: it.barcode.trim(),
          sellingPrice: it.sellingPrice !== '' ? Number(it.sellingPrice) : null,
          purchasePrice: it.purchasePrice !== '' ? Number(it.purchasePrice) : null,
          isBase: false,
        })),
      ];

      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('packagingType', base); // الأساسية = packagingType
      fd.append('units', JSON.stringify(units));
      fd.append('openingBalance', form.openingBalance || 0);
      fd.append('purchasePrice', form.purchasePrice || 0);
      fd.append('sellingPrice', form.sellingPrice || 0);
      fd.append('barcode', form.barcode.trim());
      images.forEach((img) => fd.append('images', img));

      const { data } = await api.post('/products', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      toast.success(`تم إنشاء الصنف ${data.serialNumber} بنجاح`);
      navigate('/products');
    } catch (err2) {
      const msg =
        err2.response?.data?.message ||
        err2.response?.data?.errors?.[0]?.msg ||
        'فشل حفظ الصنف';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const focusBarcode = () => {
    barcodeRef.current?.focus();
    toast('جاهز لمسح الباركود — وجّه الماسح هنا', { icon: '📷' });
  };

  /* ---------- المعاينة الحية ---------- */
  const previewRows = useMemo(() => {
    const rows = [{ name: form.baseUnit || 'وحدة الأساس', factor: 1, isBase: true }];
    computedChain.forEach((it) => {
      rows.push({ name: it.name.trim(), factor: it.factor, isBase: false });
    });
    return rows;
  }, [form.baseUnit, computedChain]);

  /* ---------- Render ---------- */
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <PackagePlus className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          إنشاء كرت صنف جديد
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">
          المسلسل يُنشأ تلقائياً • يمكنك رفع حتى 5 صور • الباركود يدعم الماسح الضوئي
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-6">
        {/* الاسم */}
        <div>
          <label className="label">اسم الصنف *</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            className="input"
            placeholder="مثال: شيبسي عائلي"
            required
          />
        </div>

        {/* الوحدة الأساسية */}
        <div className="rounded-xl border border-primary-100 dark:border-slate-700 bg-primary-50/40 dark:bg-slate-800/50 p-4 space-y-4">
          <div>
            <h3 className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              الوحدة الأساسية للمخزون
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              الرصيد الحالي في المخزون يُحسب بهذه الوحدة. اختر أصغر وحدة تتعامل بها (مثل: قطعة أو شريط).
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">اسم الوحدة الأساسية *</label>
              <UnitNamePicker
                value={form.baseUnit}
                onChange={(v) => setForm({ ...form, baseUnit: v })}
                placeholder="مثال: قطعة"
              />
            </div>
            <div>
              <label className="label">باركود الوحدة الأساسية</label>
              <input
                ref={barcodeRef}
                type="text"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                className="input font-mono tracking-wider"
                placeholder="امسح أو اكتب..."
              />
              <button
                type="button"
                onClick={focusBarcode}
                className="text-xs text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-1 mt-1"
              >
                <ScanBarcode className="w-3.5 h-3.5" /> تفعيل الماسح
              </button>
            </div>
          </div>
        </div>

        {/* سلسلة الوحدات الأكبر */}
        <div className="rounded-xl border border-emerald-100 dark:border-slate-700 bg-emerald-50/40 dark:bg-slate-800/50 p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-slate-100">الوحدات الأكبر (التسلسل)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                كل صف يعرّف: كام من الوحدة اللي <b>تحته</b> في السلسلة. مثال: كرتونة = 10 علبة، وعلبة = 20 شريط، وشريط = 10 قطعة.
              </p>
            </div>
            <button
              type="button"
              onClick={addChainItem}
              className="btn-secondary text-sm px-3 py-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> إضافة وحدة
            </button>
          </div>

          <div className="space-y-3">
            {chain.map((it, idx) => {
              const prevName = idx === 0 ? (form.baseUnit || 'الوحدة الأساسية') : (chain[idx - 1].name || `الوحدة السابقة`);
              return (
                <div key={it.id} className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      الوحدة #{idx + 1}
                    </span>
                    {chain.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeChainItem(it.id)}
                        className="text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 p-1 rounded"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="label">اسم الوحدة</label>
                      <UnitNamePicker
                        value={it.name}
                        onChange={(v) => updateChainItem(it.id, 'name', v)}
                        placeholder="مثال: علبة"
                      />
                    </div>
                    <div>
                      <label className="label">كام {prevName} فيها؟</label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        className="input"
                        value={it.qtyInPrev}
                        onChange={(e) => updateChainItem(it.id, 'qtyInPrev', e.target.value)}
                        placeholder="مثال: 20"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="label text-xs">باركود الوحدة (اختياري)</label>
                      <input
                        className="input font-mono text-sm"
                        value={it.barcode}
                        onChange={(e) => updateChainItem(it.id, 'barcode', e.target.value)}
                        placeholder="امسح أو اكتب..."
                      />
                    </div>
                    <div>
                      <label className="label text-xs">سعر شراء الوحدة (اختياري)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input text-sm"
                        value={it.purchasePrice}
                        onChange={(e) => updateChainItem(it.id, 'purchasePrice', e.target.value)}
                        placeholder="تلقائي"
                      />
                    </div>
                    <div>
                      <label className="label text-xs">سعر بيع الوحدة (اختياري)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input text-sm"
                        value={it.sellingPrice}
                        onChange={(e) => updateChainItem(it.id, 'sellingPrice', e.target.value)}
                        placeholder="تلقائي"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* المعاينة الحية */}
          <div className="rounded-lg bg-primary-50 dark:bg-primary-900/20 p-3 text-sm space-y-1">
            <p className="font-semibold text-primary-800 dark:text-primary-200 mb-1">معاينة التسلسل:</p>
            {previewRows.map((r, i) => (
              <p key={i} className="text-primary-700 dark:text-primary-300 flex items-center gap-1">
                {i > 0 && <ArrowLeft className="w-3 h-3" />}
                <span className="font-medium">{r.name}</span>
                {!r.isBase && (
                  <span className="text-xs text-primary-500 dark:text-primary-400">
                    (1 {r.name} = {r.factor.toLocaleString('ar-EG')} {form.baseUnit})
                  </span>
                )}
                {r.isBase && <span className="text-xs">(أساسية)</span>}
              </p>
            ))}
          </div>
        </div>

        {/* الرصيد والأسعار */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="label">الرصيد الافتتاحي ({form.baseUnit || 'الوحدة الأساسية'}) *</label>
            <input
              type="number"
              name="openingBalance"
              value={form.openingBalance}
              onChange={handleChange}
              className="input"
              placeholder="0"
              min="0"
              step="any"
              required
            />
          </div>
          <div>
            <label className="label">سعر شراء ({form.baseUnit || 'الوحدة الأساسية'}) *</label>
            <input
              type="number"
              name="purchasePrice"
              value={form.purchasePrice}
              onChange={handleChange}
              className="input"
              placeholder="0.00"
              min="0"
              step="0.01"
              required
            />
          </div>
          <div>
            <label className="label">سعر بيع ({form.baseUnit || 'الوحدة الأساسية'}) *</label>
            <input
              type="number"
              name="sellingPrice"
              value={form.sellingPrice}
              onChange={handleChange}
              className="input"
              placeholder="0.00"
              min="0"
              step="0.01"
              required
            />
          </div>
        </div>

        {/* الصور */}
        <div>
          <label className="label">صور الصنف (حتى 5 صور)</label>
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-6 text-center cursor-pointer hover:border-primary-400 hover:bg-primary-50/30 transition-colors"
          >
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">اضغط لرفع الصور</p>
            <p className="text-xs text-slate-400 mt-1">PNG, JPG, WEBP — حتى 5 ميجا لكل صورة</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              onChange={handleImages}
              className="hidden"
            />
          </div>

          {previews.length > 0 && (
            <div className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-3">
              {previews.map((src, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 group">
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute top-1 left-1 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* أزرار */}
        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4 border-t border-slate-100 dark:border-slate-700">
          <button type="button" onClick={() => navigate(-1)} className="btn-secondary flex-1 sm:flex-none">
            إلغاء
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <PackagePlus className="w-4 h-4" />
                حفظ الصنف
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default NewProduct;
