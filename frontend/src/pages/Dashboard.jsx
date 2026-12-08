import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import {
  Package,
  Boxes,
  TrendingUp,
  Wallet,
  Plus,
  ArrowLeft,
  Receipt,
  ShoppingCart,
  Users,
  Truck,
  AlertTriangle,
  Banknote,
  CreditCard,
  Calculator,
  ClipboardList,
} from 'lucide-react';
import toast from 'react-hot-toast';

const Dashboard = () => {
  const [productStats, setProductStats] = useState(null);
  const [invoiceStats, setInvoiceStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [pStats, iStats, productsRes] = await Promise.all([
          api.get('/products/stats'),
          api.get('/invoices/stats'),
          api.get('/products'),
        ]);
        setProductStats(pStats.data);
        setInvoiceStats(iStats.data);
        setRecent(productsRes.data.slice(0, 5));
      } catch (err) {
        toast.error('فشل تحميل البيانات');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 0,
    }).format(n || 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  const inv = invoiceStats || {};
  const prod = productStats || {};

  const inventoryCards = [
    {
      title: 'إجمالي الأصناف',
      value: prod.totalProducts ?? '—',
      icon: Package,
      color: 'text-blue-600 dark:text-blue-400',
      iconBg: 'bg-blue-100 dark:bg-blue-900/40',
    },
    {
      title: 'إجمالي الرصيد',
      value: prod.totalStock ?? '—',
      icon: Boxes,
      color: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-100 dark:bg-emerald-900/40',
    },
    {
      title: 'قيمة المخزون (شراء)',
      value: formatMoney(prod.purchaseValue),
      icon: Wallet,
      color: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-100 dark:bg-amber-900/40',
    },
    {
      title: 'قيمة المخزون (بيع)',
      value: formatMoney(prod.sellingValue),
      icon: TrendingUp,
      color: 'text-violet-600 dark:text-violet-400',
      iconBg: 'bg-violet-100 dark:bg-violet-900/40',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">لوحة التحكم</h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">نظرة تفصيلية على المخزون والمبيعات النقدية والآجلة</p>
        </div>
        <div className="flex gap-2">
          <Link to="/invoices/sale/new" className="btn-primary self-start">
            <Receipt className="w-4 h-4" />
            فاتورة بيع
          </Link>
          <Link to="/products/new" className="btn-secondary self-start">
            <Plus className="w-4 h-4" />
            صنف جديد
          </Link>
        </div>
      </div>

      {/* Inventory Stats */}
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">المخزون</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {inventoryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="card p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">{card.title}</p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{card.value}</p>
                </div>
                <div className={`w-11 h-11 rounded-xl ${card.iconBg} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${card.color}`} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sales breakdown: Cash vs Credit */}
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">المبيعات — نقدي وأجل</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="card p-5 border-r-4 border-r-emerald-500">
          <div className="flex items-center gap-2 mb-3">
            <Banknote className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <p className="font-semibold text-slate-900 dark:text-slate-100">مبيعات نقدية</p>
          </div>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mb-1">{formatMoney(inv.cashSales?.total)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {inv.cashSales?.count || 0} فاتورة · محصّل {formatMoney(inv.cashSales?.paid)}
          </p>
        </div>
        <div className="card p-5 border-r-4 border-r-amber-500">
          <div className="flex items-center gap-2 mb-3">
            <CreditCard className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <p className="font-semibold text-slate-900 dark:text-slate-100">مبيعات آجلة</p>
          </div>
          <p className="text-2xl font-bold text-amber-700 dark:text-amber-300 mb-1">{formatMoney(inv.creditSales?.total)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {inv.creditSales?.count || 0} فاتورة · متبقي {formatMoney(inv.creditSales?.remaining)}
          </p>
        </div>
        <div className="card p-5 border-r-4 border-r-violet-500">
          <div className="flex items-center gap-2 mb-3">
            <Receipt className="w-5 h-5 text-violet-600 dark:text-violet-400" />
            <p className="font-semibold text-slate-900 dark:text-slate-100">إجمالي المبيعات</p>
          </div>
          <p className="text-2xl font-bold text-violet-700 dark:text-violet-300 mb-1">{formatMoney(inv.sales?.total)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {inv.sales?.count || 0} فاتورة · نسبة الأجل {inv.indicators?.creditRatio || 0}%
          </p>
        </div>
      </div>

      {/* Purchases + Debts + Profit */}
      <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">المشتريات والديون والأرباح</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-2">
            <ShoppingCart className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <p className="text-sm text-slate-500 dark:text-slate-400">إجمالي المشتريات</p>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-slate-100">{formatMoney(inv.purchases?.total)}</p>
          <p className="text-xs text-slate-400 mt-1">{inv.purchases?.count || 0} فاتورة</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-2">
            <Users className="w-4 h-4 text-red-600 dark:text-red-400" />
            <p className="text-sm text-slate-500 dark:text-slate-400">ديون العملاء (عليهم)</p>
          </div>
          <p className="text-xl font-bold text-red-600 dark:text-red-400">{formatMoney(inv.clientsDebt)}</p>
          <p className="text-xs text-slate-400 mt-1">متبقي فواتير بيع {formatMoney(inv.sales?.remaining)}</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-2">
            <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <p className="text-sm text-slate-500 dark:text-slate-400">ديون الموردين (عليّا)</p>
          </div>
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400">{formatMoney(inv.suppliersDebt)}</p>
          <p className="text-xs text-slate-400 mt-1">متبقي فواتير شراء {formatMoney(inv.purchases?.remaining)}</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-2">
            <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm text-slate-500 dark:text-slate-400">إجمالي الأرباح التقريبية</p>
          </div>
          <p className={`text-xl font-bold ${(inv.profit?.gross || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
            {formatMoney(inv.profit?.gross)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            نقدي: {formatMoney(inv.profit?.cash)} · أجل: {formatMoney(inv.profit?.credit)}
          </p>
        </div>
      </div>

      {/* Indicators & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
        <div className="card p-5 lg:col-span-1">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            مؤشرات وتنبيهات
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-lg bg-red-50 dark:bg-red-900/30">
              <span className="text-sm text-red-800 dark:text-red-300">أصناف نفدت (رصيد صفر)</span>
              <Link to="/shortages" className="font-bold text-red-700 dark:text-red-300 hover:underline">
                {prod.zeroStock ?? inv.indicators?.zeroStock ?? 0}
              </Link>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-amber-50 dark:bg-amber-900/30">
              <span className="text-sm text-amber-800 dark:text-amber-300">أصناف منخفضة (≤ 5)</span>
              <span className="font-bold text-amber-700 dark:text-amber-300">{prod.lowStock ?? inv.indicators?.lowStock ?? 0}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/30">
              <span className="text-sm text-emerald-800 dark:text-emerald-300">نسبة التحصيل</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300">{inv.indicators?.collectionRate ?? 0}%</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-violet-50 dark:bg-violet-900/30">
              <span className="text-sm text-violet-800 dark:text-violet-300">نسبة البيع الآجل</span>
              <span className="font-bold text-violet-700 dark:text-violet-300">{inv.indicators?.creditRatio ?? 0}%</span>
            </div>
          </div>
          <Link
            to="/shortages"
            className="mt-4 flex items-center justify-center gap-2 w-full py-2.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-sm font-medium text-slate-700 dark:text-slate-300 transition-colors"
          >
            <ClipboardList className="w-4 h-4" />
            كشكول النواقص
          </Link>
        </div>

        {/* Recent products */}
        <div className="card overflow-hidden lg:col-span-2">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">آخر الأصناف المضافة</h2>
            <Link
              to="/products"
              className="text-sm text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 font-medium flex items-center gap-1"
            >
              عرض الكل
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-slate-500 dark:text-slate-400 mb-4">لا توجد أصناف بعد</p>
              <Link to="/products/new" className="btn-primary">
                <Plus className="w-4 h-4" />
                أضف أول صنف
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="text-right font-medium px-5 py-3">المسلسل</th>
                    <th className="text-right font-medium px-5 py-3">اسم الصنف</th>
                    <th className="text-right font-medium px-5 py-3">الرصيد</th>
                    <th className="text-right font-medium px-5 py-3">سعر الشراء</th>
                    <th className="text-right font-medium px-5 py-3">سعر البيع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {recent.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                      <td className="px-5 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">{p.serialNumber}</td>
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">{p.name}</td>
                      <td className="px-5 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                            (p.currentBalance || 0) <= 0
                              ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                              : (p.currentBalance || 0) <= 5
                              ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {p.currentBalance ?? 0}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{formatMoney(p.purchasePrice)}</td>
                      <td className="px-5 py-3 text-slate-900 dark:text-slate-100 font-medium">{formatMoney(p.sellingPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Quick links */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link to="/accounts" className="card p-4 hover:shadow-soft transition-shadow flex items-center gap-3">
          <Calculator className="w-5 h-5 text-primary-600 dark:text-primary-400" />
          <span className="text-sm font-medium">تفاصيل الحسابات</span>
        </Link>
        <Link to="/invoices?type=sale" className="card p-4 hover:shadow-soft transition-shadow flex items-center gap-3">
          <Receipt className="w-5 h-5 text-violet-600 dark:text-violet-400" />
          <span className="text-sm font-medium">فواتير البيع</span>
        </Link>
        <Link to="/invoices?type=purchase" className="card p-4 hover:shadow-soft transition-shadow flex items-center gap-3">
          <ShoppingCart className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <span className="text-sm font-medium">فواتير الشراء</span>
        </Link>
        <Link to="/shortages" className="card p-4 hover:shadow-soft transition-shadow flex items-center gap-3">
          <ClipboardList className="w-5 h-5 text-red-600 dark:text-red-400" />
          <span className="text-sm font-medium">كشكول النواقص</span>
        </Link>
      </div>
    </div>
  );
};

export default Dashboard;
