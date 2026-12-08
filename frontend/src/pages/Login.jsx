import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { Eye, EyeOff, Shield, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';

const Login = () => {
  const [needsSetup, setNeedsSetup] = useState(false);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [checking, setChecking] = useState(true);
  const [form, setForm] = useState({ username: '', password: '', name: '' });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login, setupSuperAdmin } = useAuth();
  const { companyName } = useSettings();
  const navigate = useNavigate();

  const WHATSAPP_NUMBER = '201553531373';
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}`;

  useEffect(() => {
    api
      .get('/auth/setup-status')
      .then((res) => {
        setNeedsSetup(!!res.data.needsSetup);
        setBootstrapRequired(!!res.data.bootstrapRequired);
      })
      .catch(() => setNeedsSetup(false))
      .finally(() => setChecking(false));
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (needsSetup) {
        await setupSuperAdmin(form.username, form.password, form.name);
        toast.success('تم إنشاء حساب المشرف العام بنجاح');
      } else {
        await login(form.username, form.password);
        toast.success('مرحباً بك');
      }
      navigate('/');
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.msg ||
        'حدث خطأ، حاول مرة أخرى';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      {/* ==================== الجانب الأيسر: اللوجو ==================== */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-primary-700 via-primary-800 to-slate-900 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-20 right-20 w-72 h-72 rounded-full bg-primary-400 blur-3xl" />
          <div className="absolute bottom-32 left-16 w-96 h-96 rounded-full bg-blue-500 blur-3xl" />
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center px-16 w-full">
          {/* اللوجو */}
          <div className="w-40 h-40 rounded-3xl bg-white/10 backdrop-blur flex items-center justify-center mb-8 p-4 shadow-2xl ring-1 ring-white/20">
            <img
              src="/logo.png"
              alt={companyName || 'حل سريع'}
              className="w-full h-full object-contain"
            />
          </div>

          {/* اسم الشركة */}
          <h1 className="text-4xl font-bold leading-tight mb-3 text-white text-center">
            {companyName || 'حل سريع'}
          </h1>

          {/* وصف بسيط */}
          <p className="text-primary-100 text-lg text-center max-w-md">
            نظام إدارة المخزون
          </p>

          {/* أيقونة واتساب */}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-10 inline-flex items-center gap-3 px-6 py-3 rounded-full bg-green-500 hover:bg-green-600 text-white font-medium transition-all shadow-lg hover:shadow-xl hover:scale-105"
            title="تواصل معنا على واتساب"
          >
            <MessageCircle className="w-5 h-5" />
            <span dir="ltr">01553531373</span>
          </a>
        </div>
      </div>

      {/* ==================== الجانب الأيمن: الفورم ==================== */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          {/* اللوجو للموبايل */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-12 h-12 rounded-xl bg-white shadow-md p-1.5 flex items-center justify-center">
              <img
                src="/logo.png"
                alt={companyName || 'حل سريع'}
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h2 className="font-bold text-xl text-slate-900 dark:text-slate-100">
                {companyName || 'حل سريع'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                إدارة المخزون
              </p>
            </div>
          </div>

          {needsSetup ? (
            <>
              <div className="flex items-center gap-2 mb-2 text-amber-600 dark:text-amber-400">
                <Shield className="w-5 h-5" />
                <span className="text-sm font-medium">إعداد أولي للنظام</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">
                إنشاء المشرف العام
              </h2>
              <p className="text-slate-500 dark:text-slate-400 mb-8">
                أنشئ حساب صاحب النظام — بعدها ستضيف الشركات ومستخدميها من لوحة التحكم
              </p>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-1">
                تسجيل الدخول
              </h2>
              <p className="text-slate-500 dark:text-slate-400 mb-8">
                أدخل بياناتك للوصول إلى لوحة التحكم
              </p>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {needsSetup && (
              <div>
                <label className="label">الاسم الكامل</label>
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  className="input"
                  placeholder="مثال: أحمد محمد"
                />
              </div>
            )}

            <div>
              <label className="label">اسم المستخدم</label>
              <input
                type="text"
                name="username"
                value={form.username}
                onChange={handleChange}
                className="input"
                placeholder="username"
                required
                autoComplete="username"
              />
            </div>

            <div>
              <label className="label">كلمة المرور</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  className="input pl-11"
                  placeholder="••••••••"
                  required
                  minLength={12}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? (
                <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : needsSetup ? (
                'إنشاء المشرف العام'
              ) : (
                'دخول'
              )}
            </button>
          </form>

          {!needsSetup && (
            <p className="mt-6 text-center text-sm text-slate-400 dark:text-slate-500">
              {bootstrapRequired
                ? 'يجب على مسؤول الخادم إنشاء حساب المشرف الأول من الطرفية قبل تسجيل الدخول.'
                : 'لا يمكن إنشاء حساب من هنا — تواصل مع مدير النظام'}
            </p>
          )}

          {/* واتساب للموبايل */}
          <div className="lg:hidden mt-8 flex justify-center">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-green-500 hover:bg-green-600 text-white font-medium transition-all shadow-md"
            >
              <MessageCircle className="w-4 h-4" />
              <span dir="ltr">01553531373</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
