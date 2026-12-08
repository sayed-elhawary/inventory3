import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { Wallet, Undo2, AlertCircle, RefreshCw } from 'lucide-react';
import { formatMoney } from '../utils/date';
import toast from 'react-hot-toast';

const PosHandover = () => {
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [closingCash, setClosingCash] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const loadSession = async () => {
    setLoadingSession(true);
    try {
      const { data } = await api.get('/pos/current');
      setSession(data);
    } catch {
      setSession(null);
    } finally {
      setLoadingSession(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, []);

  const handleClose = async () => {
    if (!session) return;
    const counted = Number(closingCash);
    if (!Number.isFinite(counted) || counted < 0) {
      toast.error('أدخل مبلغ النقدية الفعلي بشكل صحيح');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/pos/' + session._id + '/close', {
        closingCash: counted,
        notes,
      });
      setResult(data);
      toast.success('تم إغلاق وتسليم الدرج');
    } catch (e) {
      toast.error(e.response?.data?.message || 'فشل الإغلاق');
    } finally {
      setLoading(false);
    }
  };

  // ===== Result screen =====
  if (result) {
    const totalRefunds = result.totalRefunds || 0;
    const totalReturnsValue = result.totalReturnsValue || 0;

    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="card p-6 space-y-4">
          <div className="text-center">
            <h1 className="text-xl font-bold text-emerald-600 dark:text-emerald-400">تم التسليم</h1>
            <p className="font-mono text-sm mt-1 text-slate-500 dark:text-slate-400">{result.serialNumber}</p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">نقدية الافتتاح</span>
              <span className="font-semibold">{formatMoney(result.openingCash)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">مبيعات نقدية (إجمالي)</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {formatMoney((result.totalCashSales || 0) + totalRefunds)}
              </span>
            </div>
            {totalRefunds > 0 && (
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Undo2 className="w-3.5 h-3.5" /> مرتجعات نقدية
                </span>
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  − {formatMoney(totalRefunds)}
                </span>
              </div>
            )}
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">صافي النقدية المتوقع</span>
              <span className="font-semibold">{formatMoney(result.expectedCash)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">العد الفعلي</span>
              <span className="font-semibold">{formatMoney(result.closingCash)}</span>
            </div>
            <div className="flex justify-between py-2 bg-slate-50 dark:bg-slate-800/50 rounded px-2 -mx-2">
              <span className="font-semibold">الفرق</span>
              <span className={`font-bold ${result.difference === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatMoney(result.difference)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
              <span>عدد الحركات</span>
              <span>{result.salesCount || 0}</span>
            </div>
            {totalReturnsValue > 0 && (
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>قيمة المرتجعات (إجمالي)</span>
                <span>{formatMoney(totalReturnsValue)}</span>
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <Link to="/pos/statement" className="btn-secondary flex-1 text-sm text-center">كشف التسليمات</Link>
            <button onClick={() => navigate('/pos')} className="btn-primary flex-1 text-sm">فتح درج جديد</button>
          </div>
        </div>
      </div>
    );
  }

  // ===== Loading =====
  if (loadingSession) {
    return (
      <div className="flex justify-center py-24">
        <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  // ===== No session =====
  if (!session) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <p className="text-slate-500 dark:text-slate-400 mb-4">لا توجد جلسة مفتوحة</p>
        <Link to="/pos" className="btn-primary">فتح الدرج</Link>
      </div>
    );
  }

  // ===== Open session preview =====
  const openingCash = session.openingCash || 0;
  const totalCashSales = session.totalCashSales || 0;
  const totalRefunds = session.totalRefunds || 0;
  const totalReturnsValue = session.totalReturnsValue || 0;
  const expectedCash = session.expectedCash ?? (openingCash + totalCashSales);
  const entered = Number(closingCash);
  const hasEntered = closingCash !== '' && Number.isFinite(entered);
  const difference = hasEntered ? entered - expectedCash : 0;

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      <div className="card p-6 space-y-5">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary-600 dark:text-primary-400" /> تسليم نقطة البيع / الدرج
          </h1>
          <button onClick={loadSession} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" title="تحديث">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 -mt-2">{session.serialNumber}</p>

        {/* Preview of expected cash */}
        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">نقدية الافتتاح</span>
            <span className="font-medium">{formatMoney(openingCash)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">مبيعات نقدية</span>
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              {formatMoney(totalCashSales + totalRefunds)}
            </span>
          </div>
          {totalRefunds > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Undo2 className="w-3.5 h-3.5" /> مرتجعات نقدية
              </span>
              <span className="font-medium text-rose-600 dark:text-rose-400">
                − {formatMoney(totalRefunds)}
              </span>
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
            <span className="font-semibold">النقدية المتوقعة في الدرج</span>
            <span className="font-bold text-primary-700 dark:text-primary-300">
              {formatMoney(expectedCash)}
            </span>
          </div>
          {totalReturnsValue > 0 && (
            <p className="text-[11px] text-slate-400 pt-1">
              إجمالي قيمة المرتجعات: {formatMoney(totalReturnsValue)}
            </p>
          )}
        </div>

        <div>
          <label className="label">عد النقدية الفعلي عند الإغلاق *</label>
          <input
            className="input no-spinner text-center text-lg"
            value={closingCash}
            onChange={(e) => setClosingCash(e.target.value)}
            placeholder="0"
            autoFocus
          />
        </div>

        {hasEntered && (
          <div className={`rounded-lg p-3 flex items-center justify-between text-sm ${
            difference === 0
              ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'
          }`}>
            <span className="flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              {difference === 0 ? 'مطابق للمتوقع' : difference > 0 ? 'زيادة عن المتوقع' : 'عجز عن المتوقع'}
            </span>
            <span className="font-bold">{formatMoney(Math.abs(difference))}</span>
          </div>
        )}

        <div>
          <label className="label">ملاحظات</label>
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <button
          onClick={handleClose}
          disabled={loading || !hasEntered}
          className="btn-primary w-full py-3 disabled:opacity-50"
        >
          {loading ? 'جاري الإغلاق...' : 'إغلاق وتسليم'}
        </button>
      </div>
    </div>
  );
};

export default PosHandover;
