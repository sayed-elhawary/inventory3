import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { Truck, Plus, Search, Trash2, FileText, Phone } from 'lucide-react';
import toast from 'react-hot-toast';

const Suppliers = () => {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchSuppliers = async () => {
    try {
      const { data } = await api.get('/suppliers');
      setSuppliers(data);
    } catch {
      toast.error('فشل تحميل الموردين');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const handleDelete = async (id, name) => {
    if (!window.confirm(`هل أنت متأكد من حذف المورد "${name}"؟`)) return;
    try {
      await api.delete(`/suppliers/${id}`);
      toast.success('تم الحذف');
      setSuppliers((prev) => prev.filter((s) => s._id !== id));
    } catch {
      toast.error('فشل الحذف');
    }
  };

  const filtered = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.serialNumber.toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search)
  );

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 0,
    }).format(n || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">الموردين</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">{suppliers.length} مورد</p>
        </div>
        <Link to="/suppliers/new" className="btn-primary self-start">
          <Plus className="w-4 h-4" />
          مورد جديد
        </Link>
      </div>

      <div className="relative mb-6 max-w-md">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث بالاسم أو المسلسل أو التليفون..."
          className="input pr-10"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-16 text-center">
          <Truck className="w-14 h-14 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
          <p className="text-slate-500 dark:text-slate-400 mb-4">{search ? 'لا توجد نتائج' : 'لا يوجد موردين بعد'}</p>
          {!search && (
            <Link to="/suppliers/new" className="btn-primary">
              <Plus className="w-4 h-4" />
              أضف أول مورد
            </Link>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="text-right font-medium px-5 py-3">المسلسل</th>
                  <th className="text-right font-medium px-5 py-3">الاسم</th>
                  <th className="text-right font-medium px-5 py-3">التليفون</th>
                  <th className="text-right font-medium px-5 py-3">الرصيد (علينا)</th>
                  <th className="text-right font-medium px-5 py-3">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {filtered.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400">{s.serialNumber}</td>
                    <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">{s.name}</td>
                    <td className="px-5 py-3.5">
                      <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <Phone className="w-3.5 h-3.5" />
                        {s.phone}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`font-semibold ${
                          s.currentBalance > 0 ? 'text-amber-600 dark:text-amber-400' : s.currentBalance < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {formatMoney(s.currentBalance)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1">
                        <Link
                          to={`/suppliers/${s._id}/statement`}
                          className="p-1.5 rounded-lg text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/30"
                          title="كشف حساب"
                        >
                          <FileText className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => handleDelete(s._id, s.name)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default Suppliers;
