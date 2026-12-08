import { useEffect, useState } from 'react';
import api from '../api/axios';
import DateRangeFilter from '../components/DateRangeFilter';
import { todayStr } from '../utils/date';
import { ArrowLeftRight } from 'lucide-react';
import toast from 'react-hot-toast';

const typeLabels = {
  purchase: 'شراء',
  sale: 'بيع',
  purchase_return: 'مرتجع شراء',
  sale_return: 'مرتجع بيع',
  adjust: 'تسوية',
  opening: 'افتتاحي',
  transfer_in: 'تحويل وارد',
  transfer_out: 'تحويل صادر',
};

const Movements = () => {
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/stock/movements', { params: { from, to } });
      setMovements(data);
    } catch {
      toast.error('فشل التحميل');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ArrowLeftRight className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          حركة الأصناف
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">كل حركات الدخول والخروج بالتاريخ</p>
      </div>

      <div className="card p-4 mb-6">
        <DateRangeFilter from={from} to={to} onFrom={setFrom} onTo={setTo} onApply={load} />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <th className="text-right font-medium px-4 py-3">التاريخ</th>
                <th className="text-right font-medium px-4 py-3">الصنف</th>
                <th className="text-right font-medium px-4 py-3">النوع</th>
                <th className="text-right font-medium px-4 py-3">الكمية</th>
                <th className="text-right font-medium px-4 py-3">الرصيد بعد</th>
                <th className="text-right font-medium px-4 py-3">بواسطة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {movements.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-12 text-slate-400">لا توجد حركات في هذه الفترة</td></tr>
              ) : movements.map((m) => (
                <tr key={m._id}>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                    {new Date(m.createdAt).toLocaleString('ar-EG')}
                  </td>
                  <td className="px-4 py-3 font-medium">{m.productName}</td>
                  <td className="px-4 py-3 text-xs">{typeLabels[m.type] || m.type}</td>
                  <td className={`px-4 py-3 font-semibold ${m.quantity >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {m.quantity > 0 ? '+' : ''}{m.quantity}
                  </td>
                  <td className="px-4 py-3">{m.balanceAfter}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{m.createdBy?.name || m.createdBy?.username || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Movements;
