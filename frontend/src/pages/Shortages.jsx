import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import {
  ClipboardList,
  Package,
  AlertTriangle,
  Search,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import toast from 'react-hot-toast';

const Shortages = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('zero'); // zero | low | all

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/products');
      setProducts(data);
    } catch {
      toast.error('فشل تحميل الأصناف');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 0,
    }).format(n || 0);

  const zeroList = products.filter((p) => (p.currentBalance || 0) <= 0);
  const lowList = products.filter((p) => (p.currentBalance || 0) > 0 && (p.currentBalance || 0) <= 5);

  let display = filter === 'zero' ? zeroList : filter === 'low' ? lowList : [...zeroList, ...lowList];
  if (search.trim()) {
    const q = search.toLowerCase();
    display = display.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) ||
        p.serialNumber?.toLowerCase().includes(q) ||
        p.barcode?.includes(q)
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-red-600 dark:text-red-400" />
            كشكول النواقص
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            الأصناف التي نفد رصيدها أو منخفضة — راجعها وأعد الطلب من الموردين
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="btn-secondary self-start flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          تحديث
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <div className="card p-5 border-r-4 border-r-red-500">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-red-100 dark:bg-red-900/40 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">أصناف نفدت (رصيد صفر)</p>
              <p className="text-2xl font-bold text-red-600 dark:text-red-400">{zeroList.length}</p>
            </div>
          </div>
        </div>
        <div className="card p-5 border-r-4 border-r-amber-500">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
              <Package className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400">أصناف منخفضة (1–5)</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{lowList.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-4 mb-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pr-10"
            placeholder="بحث بالاسم أو المسلسل أو الباركود..."
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilter('zero')}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              filter === 'zero'
                ? 'bg-red-50 dark:bg-red-900/30 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            نفدت ({zeroList.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('low')}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              filter === 'low'
                ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            منخفضة ({lowList.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              filter === 'all'
                ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300'
                : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
            }`}
          >
            الكل
          </button>
        </div>
      </div>

      {/* List */}
      <div className="card overflow-hidden">
        {display.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <p className="text-slate-500 dark:text-slate-400">
              {filter === 'zero'
                ? 'لا توجد أصناف نفدت — ممتاز!'
                : filter === 'low'
                ? 'لا توجد أصناف منخفضة الرصيد'
                : 'لا توجد نواقص حالياً'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="text-right font-medium px-5 py-3">المسلسل</th>
                  <th className="text-right font-medium px-5 py-3">اسم الصنف</th>
                  <th className="text-right font-medium px-5 py-3">التعبئة</th>
                  <th className="text-right font-medium px-5 py-3">الرصيد</th>
                  <th className="text-right font-medium px-5 py-3">سعر الشراء</th>
                  <th className="text-right font-medium px-5 py-3">سعر البيع</th>
                  <th className="text-right font-medium px-5 py-3">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {display.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{p.serialNumber}</td>
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">{p.name}</td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{p.packagingType}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          (p.currentBalance || 0) <= 0
                            ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                            : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {p.currentBalance ?? 0} {p.packagingType || ''}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{formatMoney(p.purchasePrice)}</td>
                    <td className="px-5 py-3 font-medium">{formatMoney(p.sellingPrice)}</td>
                    <td className="px-5 py-3">
                      <Link
                        to="/invoices/purchase/new"
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        شراء
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 text-xs text-slate-400 text-center">
        يتم تحديث القائمة تلقائياً عند نفاد رصيد أي صنف أثناء البيع. استخدم زر «تحديث» لمزامنة أحدث البيانات.
      </p>
    </div>
  );
};

export default Shortages;
