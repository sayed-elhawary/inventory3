import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useTheme } from '../context/ThemeContext';
import {
  LayoutDashboard, Package, PackagePlus, Users, UserPlus, Truck,
  ShoppingCart, Receipt, FileText, Calculator, LogOut, Menu, X,
  Warehouse, Boxes, ArrowLeftRight, RotateCcw, Store, Wallet,
  ClipboardList, Shield, Settings, AlertTriangle, Moon, Sun, Clock, Building2,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { fetchInternetTime, getInternetNow } from '../utils/date';

const Sidebar = () => {
  const { user, logout } = useAuth();
  const { companyName, logoUrl } = useSettings();
  const { darkMode, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [netTime, setNetTime] = useState(null);
  const [displayTime, setDisplayTime] = useState('');

  // مزامنة الساعة مع مصدر الوقت على الإنترنت كل 30 ثانية
  useEffect(() => {
    let alive = true;

    const load = async () => {
      try {
        const result = await fetchInternetTime();

        if (alive) {
          setNetTime(result);
        }
      } catch (error) {
        console.error('Internet time synchronization failed:', error);
      }
    };

    load();

    const syncInterval = setInterval(load, 30000);

    return () => {
      alive = false;
      clearInterval(syncInterval);
    };
  }, []);

  // تحديث عرض الثواني باستخدام الساعة المرجعية المتزامنة
  // لا نستخدم Date.now() حتى لا نعتمد على ساعة جهاز الموظف
  useEffect(() => {
    const updateClock = () => {
      const internetNow = getInternetNow();

      if (!internetNow) {
        setDisplayTime('');
        return;
      }

      setDisplayTime(
        internetNow.toLocaleTimeString('ar-EG', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
          timeZone: 'Africa/Cairo',
        })
      );
    };

    updateClock();

    const clockInterval = setInterval(updateClock, 1000);

    return () => clearInterval(clockInterval);
  }, [netTime]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isSuper = user?.role === 'superadmin';

  const displayName = isSuper
    ? 'صاحب النظام'
    : (user?.company?.name || companyName || 'نظام المخازن');

  const groups = isSuper
    ? [
        {
          title: 'إدارة النظام',
          items: [
            { to: '/companies', label: 'الشركات', icon: Building2 },
          ],
        },
      ]
    : [
        {
          title: 'الرئيسية',
          items: [
            { to: '/', label: 'لوحة التحكم', icon: LayoutDashboard },
            { to: '/accounts', label: 'الحسابات', icon: Calculator },
            { to: '/inventory', label: 'المخزون', icon: Boxes },
            { to: '/warehouses', label: 'إدارة المخازن', icon: Warehouse },
            { to: '/movements', label: 'حركة الأصناف', icon: ArrowLeftRight },
            { to: '/shortages', label: 'كشكول النواقص', icon: AlertTriangle },
          ],
        },
        {
          title: 'المخزون والأصناف',
          items: [
            { to: '/products', label: 'الأصناف', icon: Package },
            { to: '/products/new', label: 'صنف جديد', icon: PackagePlus },
          ],
        },
        {
          title: 'الفواتير',
          items: [
            { to: '/invoices/purchase/new', label: 'فاتورة شراء', icon: ShoppingCart },
            { to: '/invoices/sale/new', label: 'فاتورة بيع', icon: Receipt },
            { to: '/returns/purchase', label: 'مرتجع شراء', icon: RotateCcw },
            { to: '/returns/sale', label: 'مرتجع بيع', icon: RotateCcw },
            { to: '/invoices', label: 'كل الفواتير', icon: FileText },
          ],
        },
        {
          title: 'الدرج / نقطة البيع',
          items: [
            { to: '/pos', label: 'حالة الدرج', icon: Store },
            { to: '/pos/handover', label: 'تسليم الدرج', icon: Wallet },
            { to: '/pos/statement', label: 'كشف التسليم', icon: ClipboardList },
          ],
        },
        {
          title: 'العملاء والموردين',
          items: [
            { to: '/clients', label: 'العملاء', icon: Users },
            { to: '/clients/new', label: 'عميل جديد', icon: UserPlus },
            { to: '/suppliers', label: 'الموردين', icon: Truck },
          ],
        },
        {
          title: 'النظام',
          items: [
            { to: '/users', label: 'المستخدمون', icon: Shield },
            { to: '/logs', label: 'سجل العمليات', icon: ClipboardList },
            { to: '/settings', label: 'إعدادات الشركة', icon: Settings },
          ],
        },
      ];

  const permissionForItem = (path) => {
    if (path === '/') return 'dashboard';
    if (path === '/accounts') return 'accounts.view';
    if (path === '/inventory') return 'inventory.view';
    if (path === '/warehouses') return 'warehouses.view';
    if (path === '/logs') return 'logs.view';
    if (path === '/movements') return 'movements.view';
    if (path === '/shortages') return 'shortages.view';
    if (path === '/products/new') return 'products.create';
    if (path === '/products') return 'products.view';
    if (path === '/clients/new') return 'clients.create';
    if (path === '/clients') return 'clients.view';
    if (path === '/suppliers') return 'suppliers.view';
    if (path === '/invoices/purchase/new') return 'invoices.purchase';
    if (path === '/invoices/sale/new') return 'invoices.sale';
    if (path === '/returns/purchase') return 'returns.purchase';
    if (path === '/returns/sale') return 'returns.sale';
    if (path === '/invoices') return 'invoices.view';
    if (path === '/pos/handover') return 'pos.handover';
    if (path === '/pos/statement') return 'pos.statement';
    if (path === '/pos') return 'pos.use';
    if (path === '/users') return 'users.manage';
    if (path === '/settings') return 'settings.manage';

    return null;
  };

  const visibleGroups = isSuper
    ? groups
    : groups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            const permission = permissionForItem(item.to);
            return permission && user?.permissions?.includes(permission);
          }),
        }))
        .filter((group) => group.items.length > 0);

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';

    return (
      location.pathname === path ||
      location.pathname.startsWith(path + '/')
    );
  };

  const NavContent = () => (
    <>
      <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-200/80 dark:border-slate-700">
        <div className="w-9 h-9 rounded-lg overflow-hidden bg-primary-600 flex items-center justify-center shrink-0">
          <img
            src={logoUrl}
            alt=""
            className="w-full h-full object-cover"
            onError={(e) => {
              e.target.style.display = 'none';
            }}
          />
        </div>

        <div className="min-w-0">
          <p className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">
            {displayName}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {isSuper ? 'مشرف عام' : 'نظام إدارة المخازن'}
          </p>
        </div>
      </div>

      {/* الساعة والتاريخ */}
      <div className="mx-3 mt-3 mb-1 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700">
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-1">
          <Clock className="w-3.5 h-3.5" />

          <span className="text-[11px] font-medium">
            توقيت القاهرة (من الإنترنت)
          </span>

          {netTime?.offline && (
            <span className="text-[10px] text-amber-600 dark:text-amber-400">
              (آخر مزامنة)
            </span>
          )}
        </div>

        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums tracking-wide">
          {displayTime || netTime?.time || '—:—:—'}
        </p>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {netTime?.date || 'جاري الاتصال بمصدر الوقت...'}
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-4">
        {visibleGroups.map((g) => (
          <div key={g.title}>
            <p className="px-3 mb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              {g.title}
            </p>

            <div className="space-y-0.5">
              {g.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.to);

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active
                          ? 'text-primary-600 dark:text-primary-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />

                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 dark:border-slate-700 p-4 space-y-3">
        {/* زر الوضع الليلي */}
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          {darkMode ? (
            <>
              <Sun className="w-4 h-4 text-amber-500" />
              الوضع النهاري
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-indigo-500" />
              الوضع الليلي
            </>
          )}
        </button>

        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-sm font-bold text-slate-600 dark:text-slate-300">
            {(user?.name || user?.username || 'U')[0]}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
              {user?.name || user?.username}
            </p>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user?.role === 'admin' ? 'مدير' : 'مستخدم'}
            </p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-600 hover:bg-red-50 hover:text-red-600 dark:text-slate-300 dark:hover:bg-red-900/30 dark:hover:text-red-400"
        >
          <LogOut className="w-4 h-4" />
          تسجيل الخروج
        </button>
      </div>
    </>
  );

  return (
    <>
      <div className="lg:hidden fixed top-0 inset-x-0 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 z-40 flex items-center px-4 gap-3">
        <button
          onClick={() => setOpen(true)}
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Menu className="w-5 h-5 text-slate-700 dark:text-slate-200" />
        </button>

        <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
          {companyName}
        </span>

        <div className="mr-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            title={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-amber-500" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-500" />
            )}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />

          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col shadow-xl">
            <button
              onClick={() => setOpen(false)}
              className="absolute top-3 left-3 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5 text-slate-700 dark:text-slate-200" />
            </button>

            {NavContent()}
          </aside>
        </div>
      )}

      <aside className="hidden lg:flex fixed inset-y-0 right-0 w-64 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 flex-col z-30">
        {NavContent()}
      </aside>
    </>
  );
};

export default Sidebar;
