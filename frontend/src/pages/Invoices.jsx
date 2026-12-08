import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { FileText, Search, ShoppingCart, Receipt } from 'lucide-react';
import toast from 'react-hot-toast';

const Invoices = () => {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const params = {};
      if (typeFilter) params.type = typeFilter;
      if (search.trim()) params.q = search.trim();
      const { data } = await api.get('/invoices', { params });
      setInvoices(data);
    } catch {
      toast.error('فشل تحميل الفواتير');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [typeFilter]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchInvoices();
  };

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP', maximumFractionDigits: 0 }).format(n || 0);

  const formatDate = (d) =>
    new Date(d).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });

  const statusBadge = (status) => {
    const map = {
      paid: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300',
      partial: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
      unpaid: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300',
    };
    const labels = { paid: 'مدفوعة', partial: 'جزئي', unpaid: 'غير مدفوعة' };
    return (
      <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium ${map[status] || ''}`}>
        {labels[status] || status}
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">الفواتير</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">بحث بالباركود أو اسم الصنف أو رقم الفاتورة</p>
        </div>
        <div className="flex gap-2">
          <Link to="/invoices/purchase/new" className="btn-secondary text-sm">
            <ShoppingCart className="w-4 h-4" /> شراء
          </Link>
          <Link to="/invoices/sale/new" className="btn-primary text-sm">
            <Receipt className="w-4 h-4" /> بيع
          </Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <form onSubmit={handleSearch} className="relative flex-1 max-w-md">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم فاتورة، باركود، اسم صنف، عميل..."
            className="input pr-10"
          />
        </form>
        <div className="flex gap-2">
          {[
            { v: '', l: 'الكل' },
            { v: 'purchase', l: 'شراء' },
            { v: 'sale', l: 'بيع' },
          ].map((f) => (
            <button
              key={f.v}
              type="button"
              onClick={() => setTypeFilter(f.v)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                typeFilter === f.v
                  ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-300'
                  : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {f.l}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="card p-16 text-center">
          <FileText className="w-14 h-14 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
          <p className="text-slate-500 dark:text-slate-400">لا توجد فواتير</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="text-right font-medium px-5 py-3">رقم الفاتورة</th>
                  <th className="text-right font-medium px-5 py-3">النوع</th>
                  <th className="text-right font-medium px-5 py-3">الطرف</th>
                  <th className="text-right font-medium px-5 py-3">الإجمالي</th>
                  <th className="text-right font-medium px-5 py-3">المدفوع</th>
                  <th className="text-right font-medium px-5 py-3">المتبقي</th>
                  <th className="text-right font-medium px-5 py-3">الحالة</th>
                  <th className="text-right font-medium px-5 py-3">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {invoices.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">{inv.serialNumber}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-md text-xs font-medium ${
                        inv.type === 'purchase' ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' : 'bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300'
                      }`}>
                        {inv.type === 'purchase' ? 'شراء' : 'بيع'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {inv.type === 'purchase'
                        ? inv.supplier?.name || '—'
                        : inv.client?.name || inv.customerName || '—'}
                    </td>
                    <td className="px-5 py-3.5 font-semibold">{formatMoney(inv.total)}</td>
                    <td className="px-5 py-3.5 text-emerald-600 dark:text-emerald-400">{formatMoney(inv.paidAmount)}</td>
                    <td className="px-5 py-3.5 text-red-600 dark:text-red-400">{formatMoney(inv.remainingAmount)}</td>
                    <td className="px-5 py-3.5">{statusBadge(inv.paymentStatus)}</td>
                    <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400 text-xs">{formatDate(inv.createdAt)}</td>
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

export default Invoices;
