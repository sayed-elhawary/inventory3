import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { Store, Wallet, Receipt, ClipboardList, RefreshCw, Undo2 } from 'lucide-react';
import { formatMoney } from '../utils/date';
import toast from 'react-hot-toast';

const POS = () => {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openingCash, setOpeningCash] = useState('');
  const [opening, setOpening] = useState(false);

  const loadSession = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/pos/current');
      setSession(data);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  const openSession = async () => {
    setOpening(true);
    try {
      const { data } = await api.post('/pos/open', { openingCash: Number(openingCash) || 0 });
      setSession(data);
      toast.success('تم فتح الدرج');
    } catch (e) {
      toast.error(e.response?.data?.message || 'فشل الفتح');
    } finally {
      setOpening(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="card p-8 text-center space-y-5">
          <Store className="w-12 h-12 text-primary-600 dark:text-primary-400 mx-auto" />
          <h1 className="text-xl font-bold">فتح الدرج / نقطة البيع</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            أدخل نقدية الافتتاح لبدء جلسة جديدة. البيع يتم من{' '}
            <Link to="/invoices/sale/new" className="text-primary-600 dark:text-primary-400 font-medium">فاتورة البيع</Link>
          </p>
          <div>
            <label className="label">نقدية افتتاح الدرج</label>
            <input
              className="input no-spinner text-center text-lg"
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder="0"
              autoFocus
            />
          </div>
          <button onClick={openSession} disabled={opening} className="btn-primary w-full py-3">
            {opening ? 'جاري الفتح...' : 'فتح الدرج'}
          </button>
          <div className="flex flex-col gap-2 pt-2">
            <Link to="/invoices/sale/new" className="btn-secondary w-full text-sm">فاتورة بيع</Link>
            <Link to="/pos/statement" className="text-sm text-primary-600 dark:text-primary-400">كشف تسليم الدرج</Link>
          </div>
        </div>
      </div>
    );
  }

  const currentCash = session.currentCash ?? ((session.openingCash || 0) + (session.totalCashSales || 0));
  const totalRefunds = session.totalRefunds || 0;
  const totalReturnsValue = session.totalReturnsValue || 0;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary-600 dark:text-primary-400" /> حالة الدرج
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {session.serialNumber} · مفتوحة منذ {new Date(session.openedAt).toLocaleString('ar-EG')}
          </p>
        </div>
        <button onClick={loadSession} className="btn-secondary text-sm">
          <RefreshCw className="w-4 h-4" /> تحديث
        </button>
      </div>

      <div className="card p-8 mb-6 text-center">
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">الرصيد الحالي في الدرج</p>
        <p className="text-4xl font-bold text-primary-700 dark:text-primary-300 tracking-tight">
          {formatMoney(currentCash)}
        </p>
        <p className="text-xs text-slate-400 mt-2">
          افتتاح {formatMoney(session.openingCash || 0)} + مبيعات نقدية {formatMoney(session.totalCashSales || 0)}
          {totalRefunds > 0 && (
            <> (بعد خصم مرتجعات نقدية {formatMoney(totalRefunds)})</>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">نقدية الافتتاح</p>
          <p className="text-lg font-semibold mt-1">{formatMoney(session.openingCash)}</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">مبيعات نقدية</p>
          <p className="text-lg font-semibold mt-1 text-emerald-600 dark:text-emerald-400">{formatMoney(session.totalCashSales || 0)}</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1">
            <Undo2 className="w-3 h-3" /> مرتجعات (نقدية)
          </p>
          <p className="text-lg font-semibold mt-1 text-rose-600 dark:text-rose-400">{formatMoney(totalRefunds)}</p>
          {totalReturnsValue > 0 && (
            <p className="text-[10px] text-slate-400 mt-0.5">قيمة المرتجع {formatMoney(totalReturnsValue)}</p>
          )}
        </div>
        <div className="card p-4 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">عدد الحركات</p>
          <p className="text-lg font-semibold mt-1">{session.salesCount || 0}</p>
        </div>
      </div>

      {session.openedBy && (
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 text-center">
          فتحها: {session.openedBy.name || session.openedBy.username}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link to="/invoices/sale/new" className="btn-primary flex items-center justify-center gap-2 py-3">
          <Receipt className="w-4 h-4" /> فاتورة بيع
        </Link>
        <Link to="/invoices/sale-return" className="btn-secondary flex items-center justify-center gap-2 py-3">
          <Undo2 className="w-4 h-4" /> مرتجع بيع
        </Link>
        <Link to="/pos/handover" className="btn-secondary flex items-center justify-center gap-2 py-3">
          <Wallet className="w-4 h-4" /> تسليم الدرج
        </Link>
      </div>

      <div className="mt-3">
        <Link to="/pos/statement" className="btn-secondary w-full flex items-center justify-center gap-2 py-3">
          <ClipboardList className="w-4 h-4" /> كشف التسليم
        </Link>
      </div>

      <p className="text-xs text-slate-400 text-center mt-6">
        البيع والمرتجع يتمّان من صفحات الفواتير. هذه الصفحة لعرض رصيد الدرج فقط.
      </p>
    </div>
  );
};

export default POS;
