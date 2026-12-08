import { useEffect, useMemo, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import {
  Calculator,
  ShoppingCart,
  Receipt,
  Users,
  Truck,
  TrendingUp,
  TrendingDown,
  Banknote,
  CreditCard,
  Percent,
  AlertCircle,
  BarChart3,
  Calendar,
  RotateCcw,
  Package,
  Warehouse,
  Coins,
  ArrowDownToLine,
  ArrowUpFromLine,
  Info,
  Filter,
} from 'lucide-react';
import toast from 'react-hot-toast';

/* ---------- Helpers ---------- */
const formatMoney = (n) =>
  new Intl.NumberFormat('ar-EG', {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);

const formatNumber = (n) =>
  new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(Number(n) || 0);

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '—';

const todayISO = () => {
  const d = new Date();
  return d.toISOString().slice(0, 10);
};

const startOfMonthISO = () => {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
};

/* ---------- Stat Card ---------- */
function StatCard({ title, value, subtitle, icon: Icon, color = 'primary', hint }) {
  const colorMap = {
    primary: 'bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400',
    emerald: 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400',
    amber: 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400',
    red: 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400',
    blue: 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400',
    violet: 'bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400',
    slate: 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300',
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between mb-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{title}</p>
        {Icon && (
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${colorMap[color]}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">{value}</p>
      {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
      {hint && (
        <p className="text-[11px] text-slate-400 mt-2 flex items-start gap-1">
          <Info className="w-3 h-3 mt-0.5 shrink-0" />
          <span>{hint}</span>
        </p>
      )}
    </div>
  );
}

/* ---------- Section Title ---------- */
function SectionTitle({ icon: Icon, children }) {
  return (
    <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
      {Icon && <Icon className="w-4 h-4" />}
      {children}
    </h2>
  );
}

/* ---------- الصفحة ---------- */
const Accounts = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // فلتر التاريخ
  const [from, setFrom] = useState(startOfMonthISO());
  const [to, setTo] = useState(todayISO());
  const [preset, setPreset] = useState('month'); // today | week | month | year | all | custom

  const applyPreset = (p) => {
    setPreset(p);
    const now = new Date();
    if (p === 'today') {
      const t = todayISO();
      setFrom(t);
      setTo(t);
    } else if (p === 'week') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      setFrom(d.toISOString().slice(0, 10));
      setTo(todayISO());
    } else if (p === 'month') {
      setFrom(startOfMonthISO());
      setTo(todayISO());
    } else if (p === 'year') {
      const d = new Date(now.getFullYear(), 0, 1);
      setFrom(d.toISOString().slice(0, 10));
      setTo(todayISO());
    } else if (p === 'all') {
      setFrom('');
      setTo('');
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (from) params.from = from;
      if (to) params.to = to;
      const { data: res } = await api.get('/invoices/analytics', { params });
      setData(res);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'فشل تحميل الحسابات');
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  /* ---------- derived ---------- */
  const s = data?.summary || {};
  const profit = data?.profit || {};
  const stock = data?.stock || {};
  const openings = data?.openings || {};
  const debts = data?.debts || {};
  const daily = data?.daily || [];

  const periodLabel = useMemo(() => {
    if (!from && !to) return 'كل الفترات';
    if (from && to && from === to) return `يوم ${formatDate(from)}`;
    return `من ${formatDate(from) || 'البداية'} إلى ${formatDate(to) || 'الآن'}`;
  }, [from, to]);

  const cash = s.cashSales || {};
  const credit = s.creditSales || {};
  const sales = s.sales || {};
  const purchases = s.purchases || {};

  const collectionRate = sales.total > 0 ? Math.round(((sales.paid || 0) / sales.total) * 100) : 0;
  const creditRatio = sales.total > 0 ? Math.round(((credit.total || 0) / sales.total) * 100) : 0;

  /* ---------- render ---------- */
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Calculator className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          الحسابات — تحليل كامل
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          تحليل المشتريات والمبيعات النقدية والآجلة والأرباح والديون والمؤشرات وقيمة المخزون
        </p>
      </div>

      {/* Date filter bar */}
      <div className="card p-4 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-end gap-4">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label text-xs flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> من تاريخ
              </label>
              <input
                type="date"
                value={from}
                onChange={(e) => { setFrom(e.target.value); setPreset('custom'); }}
                className="input"
              />
            </div>
            <div>
              <label className="label text-xs flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> إلى تاريخ
              </label>
              <input
                type="date"
                value={to}
                onChange={(e) => { setTo(e.target.value); setPreset('custom'); }}
                className="input"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { k: 'today', label: 'اليوم' },
              { k: 'week', label: 'آخر 7 أيام' },
              { k: 'month', label: 'هذا الشهر' },
              { k: 'year', label: 'هذه السنة' },
              { k: 'all', label: 'كل الفترات' },
            ].map((p) => (
              <button
                key={p.k}
                type="button"
                onClick={() => applyPreset(p.k)}
                className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
                  preset === p.k
                    ? 'bg-primary-600 text-white border-primary-600'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={fetchData}
              className="btn-primary px-3 py-2 text-sm"
              disabled={loading}
            >
              <Filter className="w-4 h-4" /> تطبيق
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 flex items-center gap-1">
          <Info className="w-3.5 h-3.5" />
          الفترة المطبقة: <span className="font-semibold text-slate-700 dark:text-slate-200">{periodLabel}</span>
          {' '}• الأرصدة الافتتاحية وقيمة المخزون والديون تُحسب <b>للحالة الحالية</b> ولا تتأثر بفلتر التاريخ (ماعدا حركات الفواتير).
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : !data ? (
        <div className="card p-16 text-center text-slate-500">لا توجد بيانات</div>
      ) : (
        <>
          {/* ===================== 1) KPIs ===================== */}
          <SectionTitle icon={BarChart3}>ملخص الفترة</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard
              title="صافي المبيعات"
              value={formatMoney(s.netSales)}
              subtitle={`${sales.count || 0} فاتورة · مرتجع ${formatMoney(s.saleReturns?.total)}`}
              icon={Receipt}
              color="violet"
              hint="إجمالي المبيعات − إجمالي مرتجع البيع في الفترة"
            />
            <StatCard
              title="صافي المشتريات"
              value={formatMoney(s.netPurchases)}
              subtitle={`${purchases.count || 0} فاتورة · مرتجع ${formatMoney(s.purchaseReturns?.total)}`}
              icon={ShoppingCart}
              color="blue"
              hint="إجمالي المشتريات − إجمالي مرتجع الشراء في الفترة"
            />
            <StatCard
              title="ديون العملاء (عليهم)"
              value={formatMoney(debts.clients)}
              subtitle="حالة حالية (غير مرتبطة بالفترة)"
              icon={Users}
              color="red"
              hint="إجمالي ما على العملاء من فواتير آجلة حتى الآن"
            />
            <StatCard
              title="ديون الموردين (عليّا)"
              value={formatMoney(debts.suppliers)}
              subtitle="حالة حالية (غير مرتبطة بالفترة)"
              icon={Truck}
              color="amber"
              hint="إجمالي ما عليك للموردين حتى الآن"
            />
          </div>

          {/* ===================== 2) تفصيل الفواتير ===================== */}
          <SectionTitle icon={Receipt}>تفصيل الفواتير في الفترة</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {/* مبيعات */}
            <div className="card p-5 border-t-4 border-t-violet-500">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-violet-600" /> المبيعات
              </h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">عدد الفواتير</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{sales.count || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الإجمالي قبل الخصم</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(sales.subtotal)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الخصومات</p>
                  <p className="font-bold text-red-600">{formatMoney(sales.discount)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الإجمالي بعد الخصم</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(sales.total)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المحصّل</p>
                  <p className="font-bold text-emerald-600">{formatMoney(sales.paid)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المتبقي (آجل)</p>
                  <p className="font-bold text-amber-600">{formatMoney(sales.remaining)}</p>
                </div>
              </div>
            </div>

            {/* مشتريات */}
            <div className="card p-5 border-t-4 border-t-blue-500">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-600" /> المشتريات
              </h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">عدد الفواتير</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{purchases.count || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الإجمالي قبل الخصم</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(purchases.subtotal)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الخصومات</p>
                  <p className="font-bold text-red-600">{formatMoney(purchases.discount)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الإجمالي بعد الخصم</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(purchases.total)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المدفوع</p>
                  <p className="font-bold text-emerald-600">{formatMoney(purchases.paid)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المتبقي (آجل)</p>
                  <p className="font-bold text-amber-600">{formatMoney(purchases.remaining)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* ===================== 3) نقدي vs آجل ===================== */}
          <SectionTitle icon={Banknote}>المبيعات: نقدي vs آجل</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            <div className="card p-6 border-t-4 border-t-emerald-500">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                  <Banknote className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">المبيعات النقدية</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">بدون عميل مسجل</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">إجمالي القيمة</p>
                  <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">{formatMoney(cash.total)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">عدد الفواتير</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{cash.count || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المحصّل</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{formatMoney(cash.paid)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الخصومات</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{formatMoney(cash.discount)}</p>
                </div>
              </div>
            </div>

            <div className="card p-6 border-t-4 border-t-amber-500">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
                  <CreditCard className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100">المبيعات الآجلة</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">لعميل مسجل</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">إجمالي القيمة</p>
                  <p className="text-xl font-bold text-amber-700 dark:text-amber-300">{formatMoney(credit.total)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">عدد الفواتير</p>
                  <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{credit.count || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المحصّل</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-100">{formatMoney(credit.paid)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المتبقي (دين)</p>
                  <p className="font-semibold text-red-600 dark:text-red-400">{formatMoney(credit.remaining)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* ===================== 4) المرتجعات ===================== */}
          <SectionTitle icon={RotateCcw}>المرتجعات في الفترة</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            <div className="card p-5">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <ArrowDownToLine className="w-4 h-4 text-red-600" /> مرتجع شراء
              </h3>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">عدد</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{s.purchaseReturns?.count || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">القيمة</p>
                  <p className="font-bold text-red-600">{formatMoney(s.purchaseReturns?.total)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المسترد</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(s.purchaseReturns?.refundAmount)}</p>
                </div>
              </div>
            </div>
            <div className="card p-5">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <ArrowUpFromLine className="w-4 h-4 text-emerald-600" /> مرتجع بيع
              </h3>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">عدد</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{s.saleReturns?.count || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">القيمة</p>
                  <p className="font-bold text-emerald-600">{formatMoney(s.saleReturns?.total)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">المسترد</p>
                  <p className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(s.saleReturns?.refundAmount)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* ===================== 5) الأرباح ===================== */}
          <SectionTitle icon={TrendingUp}>الأرباح (تقريبي حسب سعر الشراء وقت البيع)</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <div className="card p-6">
              <div className="flex items-center gap-2 mb-2">
                <Banknote className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">أرباح نقدي</h3>
              </div>
              <p className={`text-3xl font-bold mb-1 ${(profit.cash || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatMoney(profit.cash)}
              </p>
              <p className="text-xs text-slate-400">إيراد {formatMoney(profit.cashRevenue)} − تكلفة {formatMoney(profit.cashCogs)} − خصومات</p>
            </div>
            <div className="card p-6">
              <div className="flex items-center gap-2 mb-2">
                <CreditCard className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">أرباح آجل</h3>
              </div>
              <p className={`text-3xl font-bold mb-1 ${(profit.credit || 0) >= 0 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatMoney(profit.credit)}
              </p>
              <p className="text-xs text-slate-400">إيراد {formatMoney(profit.creditRevenue)} − تكلفة {formatMoney(profit.creditCogs)} − خصومات</p>
            </div>
            <div className="card p-6 bg-slate-50 dark:bg-slate-800">
              <div className="flex items-center gap-2 mb-2">
                {(profit.gross || 0) >= 0 ? (
                  <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <TrendingDown className="w-5 h-5 text-red-600 dark:text-red-400" />
                )}
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">إجمالي الربح الإجمالي</h3>
              </div>
              <p className={`text-3xl font-bold mb-1 ${(profit.gross || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatMoney(profit.gross)}
              </p>
              <p className="text-xs text-slate-400">
                إيراد أصناف {formatMoney(profit.revenue)} − تكلفة {formatMoney(profit.cogs)} − خصومات
              </p>
            </div>
          </div>

          {/* ===================== 6) قيمة المخزون ===================== */}
          <SectionTitle icon={Warehouse}>قيمة المخزون (الحالة الحالية)</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard
              title="عدد الأصناف"
              value={formatNumber(stock.totalProducts)}
              subtitle={`أصناف نفدت: ${stock.zeroStock || 0} · منخفضة: ${stock.lowStock || 0}`}
              icon={Package}
              color="primary"
            />
            <StatCard
              title="إجمالي الكميات بالمخزون"
              value={formatNumber(stock.totalQty)}
              subtitle="مجموع الأرصدة الحالية (بالوحدة الأساسية)"
              icon={Warehouse}
              color="slate"
            />
            <StatCard
              title="قيمة المخزون (بسعر الشراء)"
              value={formatMoney(stock.purchaseValue)}
              subtitle="التكلفة الحالية للمخزون"
              icon={Coins}
              color="blue"
              hint="مجموع (الرصيد الحالي × سعر الشراء) لكل صنف"
            />
            <StatCard
              title="قيمة المخزون (بسعر البيع)"
              value={formatMoney(stock.sellingValue)}
              subtitle={`ربح متوقع: ${formatMoney(stock.potentialProfit)}`}
              icon={TrendingUp}
              color="emerald"
              hint="مجموع (الرصيد الحالي × سعر البيع) — لو بعت كل المخزون بسعر البيع الحالي"
            />
          </div>

          {/* ===================== 7) الأرصدة الافتتاحية ===================== */}
          <SectionTitle icon={Coins}>الأرصدة الافتتاحية</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <StatCard
              title="قيمة المخزون الافتتاحي"
              value={formatMoney(openings.stockValue)}
              subtitle={`كمية افتتاحية: ${formatNumber(stock.openingQty)}`}
              icon={Package}
              color="primary"
              hint="مجموع (الرصيد الافتتاحي × سعر الشراء الحالي) لكل الأصناف"
            />
            <StatCard
              title="أرصدة افتتاحية للعملاء"
              value={formatMoney(openings.clientsBalance)}
              subtitle="من حقل openingBalance للعملاء (لو موجود)"
              icon={Users}
              color="red"
            />
            <StatCard
              title="أرصدة افتتاحية للموردين"
              value={formatMoney(openings.suppliersBalance)}
              subtitle="من حقل openingBalance للموردين (لو موجود)"
              icon={Truck}
              color="amber"
            />
          </div>

          {/* ===================== 8) المؤشرات ===================== */}
          <SectionTitle icon={Percent}>مؤشرات أداء الفترة</SectionTitle>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div className="card p-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">نسبة التحصيل</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{collectionRate}%</p>
              <p className="text-[11px] text-slate-400 mt-1">محصّل / إجمالي المبيعات</p>
            </div>
            <div className="card p-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">نسبة البيع الآجل</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{creditRatio}%</p>
              <p className="text-[11px] text-slate-400 mt-1">آجل / إجمالي المبيعات</p>
            </div>
            <div className="card p-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">أصناف نفدت</p>
              <p className="text-2xl font-bold text-red-600 dark:text-red-400">{stock.zeroStock || 0}</p>
              <p className="text-[11px] text-slate-400 mt-1">رصيد صفر أو أقل</p>
            </div>
            <div className="card p-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">أصناف منخفضة</p>
              <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">{stock.lowStock || 0}</p>
              <p className="text-[11px] text-slate-400 mt-1">رصيد من 1 إلى 5</p>
            </div>
          </div>

          {/* ===================== 9) تفصيل يومي ===================== */}
          <SectionTitle icon={Calendar}>تفصيل يومي (مبيعات ومشتريات)</SectionTitle>
          <div className="card overflow-hidden mb-8">
            {daily.length === 0 ? (
              <p className="p-8 text-center text-slate-500">لا توجد حركات في هذه الفترة</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="text-right px-4 py-3 font-medium">التاريخ</th>
                      <th className="text-right px-4 py-3 font-medium">فواتير بيع</th>
                      <th className="text-right px-4 py-3 font-medium">إجمالي بيع</th>
                      <th className="text-right px-4 py-3 font-medium">محصّل بيع</th>
                      <th className="text-right px-4 py-3 font-medium">فواتير شراء</th>
                      <th className="text-right px-4 py-3 font-medium">إجمالي شراء</th>
                      <th className="text-right px-4 py-3 font-medium">مدفوع شراء</th>
                      <th className="text-right px-4 py-3 font-medium">صافي (بيع − شراء)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {daily.map((d) => {
                      const net = (d.sales?.total || 0) - (d.purchases?.total || 0);
                      return (
                        <tr key={d.date} className="border-t border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">{formatDate(d.date)}</td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{d.sales?.count || 0}</td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatMoney(d.sales?.total)}</td>
                          <td className="px-4 py-2.5 text-emerald-600 dark:text-emerald-400">{formatMoney(d.sales?.paid)}</td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{d.purchases?.count || 0}</td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{formatMoney(d.purchases?.total)}</td>
                          <td className="px-4 py-2.5 text-blue-600 dark:text-blue-400">{formatMoney(d.purchases?.paid)}</td>
                          <td className={`px-4 py-2.5 font-semibold ${net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                            {formatMoney(net)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ===================== 10) روابط ===================== */}
          <SectionTitle icon={AlertCircle}>روابط سريعة</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Link to="/invoices?type=sale" className="card p-5 hover:shadow-soft transition-shadow flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-violet-100 dark:bg-violet-900/40 flex items-center justify-center">
                <Receipt className="w-6 h-6 text-violet-600 dark:text-violet-400" />
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">فواتير البيع</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">عرض كل فواتير البيع</p>
              </div>
            </Link>
            <Link to="/invoices?type=purchase" className="card p-5 hover:shadow-soft transition-shadow flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
                <ShoppingCart className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">فواتير الشراء</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">عرض كل فواتير الشراء</p>
              </div>
            </Link>
          </div>
        </>
      )}
    </div>
  );
};

export default Accounts;
