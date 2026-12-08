import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { Package, Plus, Search, Trash2, Image as ImageIcon, Layers } from 'lucide-react';
import toast from 'react-hot-toast';

const Products = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchProducts = async () => {
    try {
      const { data } = await api.get('/products');
      setProducts(Array.isArray(data) ? data : []);
    } catch {
      toast.error('فشل تحميل الأصناف');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleDelete = async (id, name) => {
    if (!window.confirm(`هل أنت متأكد من حذف "${name}"؟`)) return;
    try {
      await api.delete(`/products/${id}`);
      toast.success('تم الحذف بنجاح');
      setProducts((prev) => prev.filter((p) => p._id !== id));
    } catch (err) {
      toast.error(err?.response?.data?.message || 'فشل الحذف');
    }
  };

  /* ---------- Helpers ---------- */

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 0,
    }).format(Number(n) || 0);

  const imgUrl = (filename) =>
    filename
      ? `${(import.meta.env.VITE_API_URL || '/api').replace(/\/api\/?$/, '')}/uploads/${filename}`
      : null;

  // إيجاد الوحدة الأساسية
  const getBaseUnit = (p) => {
    const units = Array.isArray(p.units) ? p.units : [];
    return units.find((u) => u.isBase) || units.find((u) => Number(u.factor) === 1) || units[0];
  };

  // ترتيب الوحدات تصاعدياً حسب factor
  const sortedUnits = (p) =>
    (Array.isArray(p.units) ? p.units : [])
      .slice()
      .sort((a, b) => Number(a.factor) - Number(b.factor));

  // بناء نص العلاقة بين وحدة والأساسية، مع محاولة كشف العلاقة المشتقة
  // مثال: "كرتونة = 10 علبة (2000 قطعة)"
  const unitRelationText = (p, unit) => {
    const base = getBaseUnit(p);
    if (!base) return `${unit.name} × ${unit.factor}`;
    const baseFactor = Number(base.factor) || 1;
    const f = Number(unit.factor);
    if (f === baseFactor) return `${unit.name} (أساسية)`;

    // نشوف هل فيه وحدة أكبر من الأساسية وأصغر من الوحدة دي، ونقسم عليها
    const intermediate = sortedUnits(p)
      .filter((x) => Number(x.factor) > baseFactor && Number(x.factor) < f)
      .sort((a, b) => Number(b.factor) - Number(a.factor))[0];

    if (intermediate && f % Number(intermediate.factor) === 0) {
      const count = f / Number(intermediate.factor);
      return `${unit.name} = ${count} ${intermediate.name} (${f} ${base.name})`;
    }
    return `${unit.name} = ${f} ${base.name}`;
  };

  // ملخص الرصيد: يظهر الأساسي + ما يعادله بأكبر وحدة ممكنة
  const balanceSummary = (p) => {
    const base = getBaseUnit(p);
    const baseName = base?.name || p.packagingType || '';
    const total = Number(p.currentBalance) || 0;

    // نلاقي أكبر وحدة factor بتقسم الرصيد بدون كسر (تقريب معقول)
    const biggerUnits = sortedUnits(p)
      .filter((u) => Number(u.factor) > 1 && Number(u.factor) <= total)
      .sort((a, b) => Number(b.factor) - Number(a.factor));

    if (!biggerUnits.length) {
      return { primary: `${total} ${baseName}`, secondary: null };
    }

    const biggest = biggerUnits[0];
    const f = Number(biggest.factor);
    const count = Math.floor(total / f);
    const remainder = total % f;

    const secondary =
      remainder > 0
        ? `${count} ${biggest.name} + ${remainder} ${baseName}`
        : `${count} ${biggest.name}`;

    return { primary: `${total} ${baseName}`, secondary };
  };

  /* ---------- Search ---------- */

  const filtered = useMemo(() => {
    const s = (search || '').trim().toLowerCase();
    if (!s) return products;
    return products.filter((p) => {
      const inName = (p.name || '').toLowerCase().includes(s);
      const inSerial = (p.serialNumber || '').toLowerCase().includes(s);
      const inBarcode = typeof p.barcode === 'string' && p.barcode.toLowerCase().includes(s);
      const inUnits = (Array.isArray(p.units) ? p.units : []).some(
        (u) =>
          (u.name || '').toLowerCase().includes(s) ||
          (typeof u.barcode === 'string' && u.barcode.toLowerCase().includes(s))
      );
      return inName || inSerial || inBarcode || inUnits;
    });
  }, [products, search]);

  /* ---------- Render ---------- */

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">الأصناف</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">{products.length} صنف مسجل</p>
        </div>
        <Link to="/products/new" className="btn-primary self-start">
          <Plus className="w-4 h-4" />
          صنف جديد
        </Link>
      </div>

      {/* Search */}
      <div className="relative mb-6 max-w-md">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث بالاسم أو المسلسل أو الباركود أو اسم وحدة..."
          className="input pr-10"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-16 text-center">
          <Package className="w-14 h-14 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
          <p className="text-slate-500 dark:text-slate-400 mb-4">
            {search ? 'لا توجد نتائج مطابقة' : 'لا توجد أصناف بعد'}
          </p>
          {!search && (
            <Link to="/products/new" className="btn-primary">
              <Plus className="w-4 h-4" />
              أضف أول صنف
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const base = getBaseUnit(p);
            const baseName = base?.name || p.packagingType || '';
            const extraUnits = sortedUnits(p).filter((u) => Number(u.factor) > 1);
            const bal = balanceSummary(p);

            return (
              <div key={p._id} className="card overflow-hidden hover:shadow-soft transition-shadow">
                {/* Image */}
                <div className="h-40 bg-slate-100 dark:bg-slate-700 relative">
                  {p.images?.[0] ? (
                    <img src={imgUrl(p.images[0])} alt={p.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ImageIcon className="w-12 h-12 text-slate-300 dark:text-slate-600" />
                    </div>
                  )}
                  {p.images?.length > 1 && (
                    <span className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded-md">
                      +{p.images.length - 1}
                    </span>
                  )}
                  {extraUnits.length > 0 && (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 bg-white/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 text-xs px-2 py-0.5 rounded-md shadow">
                      <Layers className="w-3 h-3" />
                      {extraUnits.length + 1} وحدات
                    </span>
                  )}
                </div>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <p className="font-mono text-xs text-slate-400 mb-0.5">{p.serialNumber}</p>
                      <h3 className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">{p.name}</h3>
                    </div>
                    <button
                      onClick={() => handleDelete(p._id, p.name)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* الوحدة الأساسية + الباركود */}
                  <div className="flex flex-wrap gap-2 mb-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 text-xs font-semibold">
                      الوحدة الأساسية: {baseName}
                    </span>
                    {p.barcode && (
                      <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-mono">
                        {p.barcode}
                      </span>
                    )}
                  </div>

                  {/* الوحدات الإضافية */}
                  {extraUnits.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {extraUnits.map((u) => (
                        <span
                          key={u.name}
                          className="inline-flex px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 text-xs"
                          title={
                            [
                              u.barcode ? `باركود: ${u.barcode}` : null,
                              u.sellingPrice != null ? `بيع: ${formatMoney(u.sellingPrice)}` : null,
                            ]
                              .filter(Boolean)
                              .join(' • ') || undefined
                          }
                        >
                          {unitRelationText(p, u)}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* الرصيد والأسعار */}
                  <div className="grid grid-cols-3 gap-2 text-center text-sm border-t border-slate-100 dark:border-slate-700 pt-3">
                    <div>
                      <p className="text-xs text-slate-400">الرصيد</p>
                      <p className="font-semibold text-slate-800 dark:text-slate-100">{bal.primary}</p>
                      {bal.secondary && (
                        <p className="text-[11px] text-slate-400 mt-0.5">≈ {bal.secondary}</p>
                      )}
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">شراء ({baseName})</p>
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {formatMoney(base?.purchasePrice ?? p.purchasePrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">بيع ({baseName})</p>
                      <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatMoney(base?.sellingPrice ?? p.sellingPrice)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Products;
