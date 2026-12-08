import { useEffect, useState } from 'react';
import api from '../api/axios';
import DateRangeFilter from '../components/DateRangeFilter';
import { todayStr, formatMoney } from '../utils/date';
import { ClipboardList, Undo2, ChevronDown, ChevronUp, X } from 'lucide-react';
import toast from 'react-hot-toast';

const PosStatement = () => {
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [selectedLoading, setSelectedLoading] = useState(false);
  const [expanded, setExpanded] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/pos/sessions', { params: { from, to } });
      setSessions(data);
    } catch {
      toast.error('فشل التحميل');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openDetails = async (id) => {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    setSelectedLoading(true);
    try {
      const { data } = await api.get('/pos/sessions/' + id);
      setSelected(data);
    } catch {
      toast.error('فشل تحميل التفاصيل');
      setExpanded(null);
    } finally {
      setSelectedLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 mb-6">
        <ClipboardList className="w-6 h-6 text-primary-600 dark:text-primary-400" />
        كشف تسليم نقطة البيع / الدرج
      </h1>

      <div className="card p-4 mb-6">
        <DateRangeFilter from={from} to={to} onFrom={setFrom} onTo={setTo} onApply={load} />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="text-right px-3 py-3">المسلسل</th>
                  <th className="text-right px-3 py-3">الحالة</th>
                  <th className="text-right px-3 py-3">فتح</th>
                  <th className="text-right px-3 py-3">إغلاق</th>
                  <th className="text-right px-3 py-3">افتتاح</th>
                  <th className="text-right px-3 py-3">صافي المبيعات</th>
                  <th className="text-right px-3 py-3">مرتجعات نقدية</th>
                  <th className="text-right px-3 py-3">متوقع</th>
                  <th className="text-right px-3 py-3">فعلي</th>
                  <th className="text-right px-3 py-3">الفرق</th>
                  <th className="px-3 py-3 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="text-center py-12 text-slate-400">لا توجد جلسات</td>
                  </tr>
                ) : sessions.map((s) => {
                  const isExpanded = expanded === s._id;
                  return (
                    <tr key={s._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 cursor-pointer" onClick={() => openDetails(s._id)}>
                      <td className="px-3 py-3 font-mono text-xs">{s.serialNumber}</td>
                      <td className="px-3 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-md ${
                          s.status === 'open'
                            ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}>
                          {s.status === 'open' ? 'مفتوحة' : 'مغلقة'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs">{new Date(s.openedAt).toLocaleString('ar-EG')}</td>
                      <td className="px-3 py-3 text-xs">{s.closedAt ? new Date(s.closedAt).toLocaleString('ar-EG') : '—'}</td>
                      <td className="px-3 py-3">{formatMoney(s.openingCash)}</td>
                      <td className="px-3 py-3">{formatMoney(s.totalSales || 0)}</td>
                      <td className="px-3 py-3">
                        {(s.totalRefunds || 0) > 0 ? (
                          <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                            <Undo2 className="w-3 h-3" /> {formatMoney(s.totalRefunds)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">{formatMoney(s.expectedCash || 0)}</td>
                      <td className="px-3 py-3">{formatMoney(s.closingCash || 0)}</td>
                      <td className={`px-3 py-3 font-semibold ${
                        s.status === 'closed'
                          ? (s.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')
                          : 'text-slate-400'
                      }`}>
                        {s.status === 'closed' ? formatMoney(s.difference) : '—'}
                      </td>
                      <td className="px-3 py-3 text-slate-400">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Details drawer */}
      {expanded && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setExpanded(null)}>
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">تفاصيل الجلسة</h2>
              <button onClick={() => setExpanded(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedLoading ? (
              <div className="flex justify-center py-12">
                <div className="w-8 h-8 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
              </div>
            ) : selected ? (
              <SessionDetails session={selected} />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

function SessionDetails({ session }) {
  const live = session.liveTotals || {};
  const totalRefunds = session.totalRefunds ?? live.totalRefunds ?? 0;
  const totalReturnsValue = session.totalReturnsValue ?? live.totalReturnsValue ?? 0;
  const totalSales = session.totalSales ?? live.totalSales ?? 0;
  const totalCashSales = session.totalCashSales ?? live.totalCashSales ?? 0;
  const expectedCash = session.expectedCash ?? ((session.openingCash || 0) + totalCashSales);

  return (
    <div className="space-y-3 text-sm">
      <div className="flex justify-between">
        <span className="text-slate-500 dark:text-slate-400">المسلسل</span>
        <span className="font-mono text-xs">{session.serialNumber}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-500 dark:text-slate-400">الحالة</span>
        <span className="font-medium">{session.status === 'open' ? 'مفتوحة' : 'مغلقة'}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-500 dark:text-slate-400">فتحها</span>
        <span>{session.openedBy?.name || session.openedBy?.username || '—'}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-500 dark:text-slate-400">وقت الفتح</span>
        <span className="text-xs">{new Date(session.openedAt).toLocaleString('ar-EG')}</span>
      </div>
      {session.closedAt && (
        <div className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">وقت الإغلاق</span>
          <span className="text-xs">{new Date(session.closedAt).toLocaleString('ar-EG')}</span>
        </div>
      )}
      {session.closedBy && (
        <div className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">أغلقها</span>
          <span>{session.closedBy?.name || session.closedBy?.username || '—'}</span>
        </div>
      )}

      <hr className="border-slate-200 dark:border-slate-700" />

      <div className="flex justify-between">
        <span className="text-slate-500 dark:text-slate-400">نقدية الافتتاح</span>
        <span>{formatMoney(session.openingCash || 0)}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-500 dark:text-slate-400">إجمالي مبيعات نقدية</span>
        <span className="text-emerald-600 dark:text-emerald-400">{formatMoney(totalCashSales + totalRefunds)}</span>
      </div>
      {totalRefunds > 0 && (
        <div className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Undo2 className="w-3.5 h-3.5" /> مرتجعات نقدية
          </span>
          <span className="text-rose-600 dark:text-rose-400">− {formatMoney(totalRefunds)}</span>
        </div>
      )}
      <div className="flex justify-between">
        <span className="text-slate-500 dark:text-slate-400">صافي المبيعات</span>
        <span>{formatMoney(totalSales)}</span>
      </div>
      {totalReturnsValue > 0 && (
        <div className="flex justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">قيمة المرتجعات (إجمالي)</span>
          <span>{formatMoney(totalReturnsValue)}</span>
        </div>
      )}
      <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
        <span className="font-semibold">النقدية المتوقعة</span>
        <span className="font-bold text-primary-700 dark:text-primary-300">{formatMoney(expectedCash)}</span>
      </div>
      {session.status === 'closed' && (
        <>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">العد الفعلي</span>
            <span>{formatMoney(session.closingCash || 0)}</span>
          </div>
          <div className={`flex justify-between font-bold ${session.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            <span>الفرق</span>
            <span>{formatMoney(session.difference || 0)}</span>
          </div>
        </>
      )}

      <div className="flex justify-between text-xs pt-2 border-t border-slate-200 dark:border-slate-700">
        <span className="text-slate-500 dark:text-slate-400">عدد الحركات</span>
        <span>{session.salesCount || 0}</span>
      </div>

      {session.notes && (
        <div className="text-xs pt-2 border-t border-slate-200 dark:border-slate-700">
          <p className="text-slate-500 dark:text-slate-400 mb-1">ملاحظات</p>
          <p className="whitespace-pre-wrap">{session.notes}</p>
        </div>
      )}
    </div>
  );
}

export default PosStatement;
