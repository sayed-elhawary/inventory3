import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import Settings from './pages/Settings';
import ProtectedRoute from './components/ProtectedRoute';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import NewProduct from './pages/NewProduct';
import Clients from './pages/Clients';
import NewClient from './pages/NewClient';
import ClientStatement from './pages/ClientStatement';
import Suppliers from './pages/Suppliers';
import NewSupplier from './pages/NewSupplier';
import SupplierStatement from './pages/SupplierStatement';
import PurchaseInvoice from './pages/PurchaseInvoice';
import SaleInvoice from './pages/SaleInvoice';
import Invoices from './pages/Invoices';
import Accounts from './pages/Accounts';
import Users from './pages/Users';
import Inventory from './pages/Inventory';
import Movements from './pages/Movements';
import PurchaseReturn from './pages/PurchaseReturn';
import SaleReturn from './pages/SaleReturn';
import POS from './pages/POS';
import PosHandover from './pages/PosHandover';
import PosStatement from './pages/PosStatement';
import Shortages from './pages/Shortages';
import Companies from './pages/Companies';
import Warehouses from './pages/Warehouses';
import Logs from './pages/Logs';

function AppLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-925 transition-colors">
      <Sidebar />
      <div className="lg:mr-64 pt-14 lg:pt-0 min-h-screen">
        <main>{children}</main>
      </div>
    </div>
  );
}

function ThemedToaster() {
  const { darkMode } = useTheme();
  return (
    <Toaster
      position="top-center"
      toastOptions={{
        duration: 3000,
        style: {
          fontFamily: 'IBM Plex Sans Arabic, sans-serif',
          fontSize: '14px',
          background: darkMode ? '#1e293b' : '#ffffff',
          color: darkMode ? '#f1f5f9' : '#1e293b',
          border: darkMode ? '1px solid #334155' : '1px solid #e2e8f0',
        },
      }}
    />
  );
}

const P = ({ children }) => (
  <ProtectedRoute><AppLayout>{children}</AppLayout></ProtectedRoute>
);

function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
    <SettingsProvider>
      <BrowserRouter>
        <ThemedToaster />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<P><Dashboard /></P>} />
          <Route path="/accounts" element={<P><Accounts /></P>} />
          <Route path="/inventory" element={<P><Inventory /></P>} />
          <Route path="/warehouses" element={<P><Warehouses /></P>} />
          <Route path="/logs" element={<P><Logs /></P>} />
          <Route path="/movements" element={<P><Movements /></P>} />
          <Route path="/products" element={<P><Products /></P>} />
          <Route path="/products/new" element={<P><NewProduct /></P>} />
          <Route path="/clients" element={<P><Clients /></P>} />
          <Route path="/clients/new" element={<P><NewClient /></P>} />
          <Route path="/clients/:id/statement" element={<P><ClientStatement /></P>} />
          <Route path="/suppliers" element={<P><Suppliers /></P>} />
          <Route path="/suppliers/new" element={<P><NewSupplier /></P>} />
          <Route path="/suppliers/:id/statement" element={<P><SupplierStatement /></P>} />
          <Route path="/invoices" element={<P><Invoices /></P>} />
          <Route path="/invoices/purchase/new" element={<P><PurchaseInvoice /></P>} />
          <Route path="/invoices/sale/new" element={<P><SaleInvoice /></P>} />
          <Route path="/returns/purchase" element={<P><PurchaseReturn /></P>} />
          <Route path="/returns/sale" element={<P><SaleReturn /></P>} />
          <Route path="/pos" element={<P><POS /></P>} />
          <Route path="/pos/handover" element={<P><PosHandover /></P>} />
          <Route path="/pos/statement" element={<P><PosStatement /></P>} />
          <Route path="/shortages" element={<P><Shortages /></P>} />
          <Route path="/users" element={<P><Users /></P>} />
          <Route path="/companies" element={<P><Companies /></P>} />
          <Route path="/settings" element={<P><Settings /></P>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SettingsProvider>
    </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
