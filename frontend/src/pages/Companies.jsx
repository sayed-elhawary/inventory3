import { useState, useEffect } from 'react';
import api from '../api/axios';
import toast from 'react-hot-toast';
import {
  Building2, Plus, Users, Power, PowerOff, X, Eye, UserPlus,
} from 'lucide-react';

const Companies = () => {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    adminUsername: '',
    adminPassword: '',
    adminName: '',
  });
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    name: '',
    role: 'admin',
  });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get('/companies');
      setCompanies(data);
    } catch (e) {
      toast.error(e.response?.data?.message || 'فشل تحميل الشركات');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/companies', form);
      toast.success('تم إنشاء الشركة ومديرها بنجاح');
      setShowForm(false);
      setForm({
        name: '',
        phone: '',
        address: '',
        adminUsername: '',
        adminPassword: '',
        adminName: '',
      });
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.errors?.[0]?.msg || 'خطأ');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (id) => {
    try {
      await api.patch(`/companies/${id}/toggle`);
      toast.success('تم تحديث حالة الشركة');
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'خطأ');
    }
  };

  const openDetail = async (id) => {
    try {
      const { data } = await api.get(`/companies/${id}`);
      setDetail(data);
    } catch (e) {
      toast.error(e.response?.data?.message || 'خطأ');
    }
  };

  const addUser = async (e) => {
    e.preventDefault();
    if (!detail?.company?._id) return;
    setSaving(true);
    try {
      await api.post(`/companies/${detail.company._id}/users`, userForm);
      toast.success('تم إضافة المستخدم');
      setUserForm({ username: '', password: '', name: '', role: 'admin' });
      openDetail(detail.company._id);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'خطأ');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex justify-center">
        <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Building2 className="w-7 h-7 text-primary-600" />
            إدارة الشركات
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            أنت صاحب النظام — أنشئ شركة ثم أنشئ لها مستخدمين منفصلين
          </p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn-primary">
          <Plus className="w-4 h-4" />
          شركة جديدة
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {companies.map((c) => (
          <div
            key={c._id}
            className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-lg text-slate-900 dark:text-slate-100">{c.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{c.slug}</p>
              </div>
              <span
                className={`text-xs px-2 py-1 rounded-full font-medium ${
                  c.isActive
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                }`}
              >
                {c.isActive ? 'نشطة' : 'معطلّة'}
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Users className="w-4 h-4" />
              {c.usersCount || 0} مستخدم
            </div>
            {c.phone && <p className="text-sm text-slate-500 mt-1">{c.phone}</p>}
            <div className="mt-4 flex gap-2">
              <button onClick={() => openDetail(c._id)} className="btn-secondary text-sm flex-1">
                <Eye className="w-3.5 h-3.5" />
                التفاصيل
              </button>
              <button onClick={() => toggleActive(c._id)} className="btn-secondary text-sm" title={c.isActive ? 'تعطيل' : 'تفعيل'}>
                {c.isActive ? <PowerOff className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        ))}
        {companies.length === 0 && (
          <div className="col-span-full text-center py-16 text-slate-400">
            لا توجد شركات بعد — اضغط «شركة جديدة» للبدء
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">شركة جديدة</h2>
              <button onClick={() => setShowForm(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="label">اسم الشركة *</label>
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">الهاتف</label>
                  <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className="label">العنوان</label>
                  <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </div>
              </div>
              <hr className="border-slate-200 dark:border-slate-700" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">مدير الشركة (يوزر منفصل)</p>
              <div>
                <label className="label">اسم المدير</label>
                <input className="input" value={form.adminName} onChange={(e) => setForm({ ...form, adminName: e.target.value })} placeholder="اختياري" />
              </div>
              <div>
                <label className="label">اسم المستخدم للمدير *</label>
                <input className="input" required minLength={3} value={form.adminUsername} onChange={(e) => setForm({ ...form, adminUsername: e.target.value })} />
              </div>
              <div>
                <label className="label">كلمة مرور المدير *</label>
                <input className="input" type="password" required minLength={12} value={form.adminPassword} onChange={(e) => setForm({ ...form, adminPassword: e.target.value })} />
              </div>
              <button type="submit" disabled={saving} className="btn-primary w-full">
                {saving ? 'جاري الحفظ...' : 'إنشاء الشركة والمدير'}
              </button>
            </form>
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{detail.company.name}</h2>
              <button onClick={() => setDetail(null)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-500 mb-4">المستخدمون المرتبطون بهذه الشركة فقط</p>
            <ul className="space-y-2 mb-6">
              {(detail.users || []).map((u) => (
                <li key={u._id} className="flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 rounded-xl px-3 py-2">
                  <div>
                    <p className="font-medium text-slate-800 dark:text-slate-100">{u.name || u.username}</p>
                    <p className="text-xs text-slate-400">@{u.username} · {u.role === 'admin' ? 'مدير' : 'مستخدم'}</p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${u.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                    {u.isActive ? 'نشط' : 'معطل'}
                  </span>
                </li>
              ))}
              {(!detail.users || detail.users.length === 0) && (
                <li className="text-sm text-slate-400 text-center py-4">لا يوجد مستخدمون</li>
              )}
            </ul>

            <form onSubmit={addUser} className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-4">
              <p className="text-sm font-medium flex items-center gap-2">
                <UserPlus className="w-4 h-4" />
                إضافة مستخدم للشركة
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input className="input" placeholder="الاسم" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
                <select className="input" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
                  <option value="admin">مدير</option>
                  <option value="user">مستخدم</option>
                </select>
              </div>
              <input className="input" required minLength={3} placeholder="اسم المستخدم *" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} />
              <input className="input" type="password" required minLength={12} placeholder="كلمة المرور *" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
              <button type="submit" disabled={saving} className="btn-primary w-full">
                {saving ? '...' : 'إضافة المستخدم'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Companies;
