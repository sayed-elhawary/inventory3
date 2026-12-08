import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const permissionForPath = (path) => {
  if (path === '/') return 'dashboard';
  if (path === '/accounts' || path.startsWith('/accounts/')) return 'accounts.view';
  if (path === '/inventory' || path.startsWith('/inventory/')) return 'inventory.view';
  if (path === '/movements' || path.startsWith('/movements/')) return 'movements.view';
  if (path === '/shortages' || path.startsWith('/shortages/')) return 'shortages.view';
  if (path === '/products/new') return 'products.create';
  if (path.startsWith('/products')) return 'products.view';
  if (path === '/clients/new') return 'clients.create';
  if (path.includes('/statement') && path.startsWith('/clients')) return 'clients.view';
  if (path.startsWith('/clients')) return 'clients.view';
  if (path === '/suppliers/new') return 'suppliers.create';
  if (path.includes('/statement') && path.startsWith('/suppliers')) return 'suppliers.view';
  if (path.startsWith('/suppliers')) return 'suppliers.view';
  if (path === '/invoices/purchase/new') return 'invoices.purchase';
  if (path === '/invoices/sale/new') return 'invoices.sale';
  if (path === '/returns/purchase') return 'returns.purchase';
  if (path === '/returns/sale') return 'returns.sale';
  if (path.startsWith('/invoices')) return 'invoices.view';
  if (path === '/pos/handover') return 'pos.handover';
  if (path === '/pos/statement') return 'pos.statement';
  if (path.startsWith('/pos')) return 'pos.use';
  if (path.startsWith('/users')) return 'users.manage';
  if (path.startsWith('/settings')) return 'settings.manage';
  if (path.startsWith('/companies')) return 'superadmin';
  return null;
};

const firstAllowedPath = (user) => {
  const choices = [
    ['dashboard', '/'],
    ['accounts.view', '/accounts'],
    ['inventory.view', '/inventory'],
    ['movements.view', '/movements'],
    ['products.view', '/products'],
    ['clients.view', '/clients'],
    ['suppliers.view', '/suppliers'],
    ['invoices.view', '/invoices'],
    ['pos.use', '/pos'],
    ['shortages.view', '/shortages'],
    ['users.manage', '/users'],
    ['settings.manage', '/settings'],
  ];
  return choices.find(([permission]) => user?.permissions?.includes(permission))?.[1] || null;
};

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-800">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  if (user.role === 'superadmin') {
    const allowed = ['/companies', '/settings'];
    if (!allowed.some((p) => location.pathname === p || location.pathname.startsWith(p + '/'))) {
      return <Navigate to="/companies" replace />;
    }
    return children;
  }

  const required = permissionForPath(location.pathname);
  if (required === 'superadmin' || !required || !user.permissions?.includes(required)) {
    const fallback = firstAllowedPath(user);
    if (fallback && fallback !== location.pathname) return <Navigate to={fallback} replace />;
    return (
      <div className="max-w-xl mx-auto mt-16 p-6 text-center">
        <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">غير مسموح بالدخول</h1>
        <p className="mt-2 text-slate-500 dark:text-slate-400">حسابك لا يملك صلاحية فتح هذه الصفحة. تواصل مع مدير الشركة لمنحك الصلاحية المطلوبة.</p>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
