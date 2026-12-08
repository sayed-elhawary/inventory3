import { useEffect, useState } from 'react';
import api from '../api/axios';
import { UserPlus, Trash2, Shield, Pencil, X } from 'lucide-react';
import toast from 'react-hot-toast';

const emptyForm = { username: '', password: '', name: '', role: 'user', permissions: [] };

const Users = () => {
  const [users, setUsers] = useState([]);
  const [perms, setPerms] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    try {
      const [u, p] = await Promise.all([api.get('/users'), api.get('/users/permissions-list')]);
      setUsers(u.data);
      setPerms(p.data);
    } catch (e) {
      toast.error(e.response?.data?.message || 'فشل التحميل');
    }
  };

  useEffect(() => { load(); }, []);

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const togglePerm = (key) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter((x) => x !== key)
        : [...f.permissions, key],
    }));
  };

  const selectAll = () => setForm((f) => ({ ...f, permissions: perms.map((p) => p.key) }));
  const clearAll = () => setForm((f) => ({ ...f, permissions: [] }));

  const startEdit = (u) => {
    setEditingId(u._id);
    setForm({
      username: u.username || '',
      password: '',
      name: u.name || '',
      role: u.role === 'admin' ? 'admin' : 'user',
      permissions: Array.isArray(u.permissions) ? [...u.permissions] : [],
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        name: form.name,
        role: form.role,
        permissions: form.permissions,
      };
      if (form.password) payload.password = form.password;

      if (editingId) {
        await api.put('/users/' + editingId, payload);
        toast.success('تم تحديث بيانات وصلاحيات المستخدم');
      } else {
        await api.post('/users', form);
        toast.success('تم إنشاء المستخدم');
      }
      closeForm();
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل الحفظ');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!confirm('حذف المستخدم ' + name + '؟')) return;
    try {
      await api.delete('/users/' + id);
      toast.success('تم الحذف');
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'فشل الحذف');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6 gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Shield className="w-6 h-6 text-primary-600 dark:text-primary-400" />
            المستخدمون والصلاحيات
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">حدد صلاحيات كل مستخدم بدقة، ويمكنك تعديلها لاحقًا</p>
        </div>
        <button onClick={() => { closeForm(); setShowForm(true); }} className="btn-primary">
          <UserPlus className="w-4 h-4" /> مستخدم جديد
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="card p-6 mb-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-800 dark:text-slate-100">{editingId ? 'تعديل المستخدم والصلاحيات' : 'إنشاء مستخدم جديد'}</h2>
            <button type="button" onClick={closeForm} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700" title="إغلاق">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">اسم المستخدم *</label>
              <input className="input" value={form.username} readOnly={!!editingId} onChange={(e) => setForm({ ...form, username: e.target.value })} required minLength={3} />
            </div>
            <div>
              <label className="label">{editingId ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}</label>
              <input type="password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editingId} minLength={12} placeholder={editingId ? 'اتركها فارغة دون تغيير' : ''} />
            </div>
            <div>
              <label className="label">الاسم</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="label">الدور</label>
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="user">مستخدم</option>
              <option value="admin">مدير شركة (بالصلاحيات المحددة أدناه)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2 gap-2">
              <label className="label mb-0">الصلاحيات المسموح بها</label>
              <div className="flex gap-3">
                <button type="button" onClick={selectAll} className="text-xs text-primary-600 dark:text-primary-400">تحديد الكل</button>
                <button type="button" onClick={clearAll} className="text-xs text-slate-500 dark:text-slate-400">مسح الكل</button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto border border-slate-100 dark:border-slate-700 rounded-lg p-3">
              {perms.map((p) => (
                <label key={p.key} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 rounded px-2 py-1.5">
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(p.key)}
                    onChange={() => togglePerm(p.key)}
                    className="rounded border-slate-300 dark:border-slate-600 text-primary-600 dark:text-primary-400"
                  />
                  {p.label}
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-2">المستخدم لن يرى الأقسام غير المحددة، ولن يستطيع استدعاء وظائفها من السيرفر.</p>
          </div>

          <div className="flex gap-2">
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? 'جاري الحفظ...' : editingId ? 'حفظ التعديلات' : 'حفظ المستخدم'}
            </button>
            <button type="button" onClick={closeForm} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700">إلغاء</button>
          </div>
        </form>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <th className="text-right font-medium px-5 py-3">الاسم</th>
                <th className="text-right font-medium px-5 py-3">المستخدم</th>
                <th className="text-right font-medium px-5 py-3">الدور</th>
                <th className="text-right font-medium px-5 py-3">الصلاحيات</th>
                <th className="text-right font-medium px-5 py-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="px-5 py-3 font-medium">{u.name}</td>
                  <td className="px-5 py-3 font-mono text-xs">{u.username}</td>
                  <td className="px-5 py-3">
                    <span className="text-xs px-2 py-0.5 rounded-md font-medium bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                      {u.role === 'admin' ? 'مدير' : 'مستخدم'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">{(u.permissions || []).length} صلاحية</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => startEdit(u)} className="p-1.5 text-slate-400 hover:text-primary-600" title="تعديل الصلاحيات">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(u._id, u.username)} className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400" title="حذف">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!users.length && (
                <tr><td colSpan="5" className="px-5 py-8 text-center text-slate-400">لا يوجد مستخدمون</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Users;
