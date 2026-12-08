import { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import {
  Settings as SettingsIcon, Upload, Building2, Download, UploadCloud,
  Trash2, AlertTriangle, Database,
} from 'lucide-react';
import toast from 'react-hot-toast';

const Settings = () => {
  const { companyName, logoUrl, refresh } = useSettings();
  const { user } = useAuth();
  const [name, setName] = useState(companyName);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [wipeConfirm, setWipeConfirm] = useState('');
  const [showWipe, setShowWipe] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    setName(companyName);
  }, [companyName]);

  const saveName = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('اكتب اسم الشركة');
    setSaving(true);
    try {
      await api.put('/settings/company', { companyName: name.trim() });
      await refresh();
      toast.success('تم تحديث اسم الشركة في النظام كله');
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل الحفظ');
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    setUploading(true);
    try {
      await api.post('/settings/logo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refresh();
      toast.success('تم تحديث الشعار');
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل رفع الشعار');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const doBackup = async () => {
    setBackingUp(true);
    try {
      const res = await api.get('/settings/backup', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disp = res.headers['content-disposition'] || '';
      const match = disp.match(/filename="?([^"]+)"?/);
      a.download = match?.[1] || `backup-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('تم تنزيل النسخة الاحتياطية');
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل النسخ الاحتياطي');
    } finally {
      setBackingUp(false);
    }
  };

  const doRestore = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('استعادة النسخة ستستبدل بيانات الشركة الحالية فقط. متأكد؟')) {
      e.target.value = '';
      return;
    }
    const fd = new FormData();
    fd.append('backup', file);
    setRestoring(true);
    try {
      const { data } = await api.post('/settings/restore', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(data.message || 'تمت الاستعادة');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل الاستعادة');
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  };

  const doWipe = async () => {
    if (wipeConfirm !== 'DELETE_COMPANY_DATA') {
      return toast.error('اكتب DELETE_COMPANY_DATA للتأكيد');
    }
    if (!window.confirm('هل أنت متأكد 100%؟ لن يمكن التراجع بدون نسخة احتياطية.')) return;
    setWiping(true);
    try {
      const { data } = await api.post('/settings/wipe', {
        confirm: 'DELETE_COMPANY_DATA',
        keepUsers: true,
      });
      toast.success(data.message || 'تم حذف البيانات');
      setShowWipe(false);
      setWipeConfirm('');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل الحذف');
    } finally {
      setWiping(false);
    }
  };

  const isAdmin = user?.role === 'admin';

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-8">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
        <SettingsIcon className="w-6 h-6 text-primary-600 dark:text-primary-400" />
        إعدادات الشركة
      </h1>

      {/* Branding */}
      <div className="card p-6 space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 flex items-center justify-center">
            <img src={logoUrl} alt="logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">{companyName}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">الشعار الافتراضي يمكن تغييره</p>
            <label className="btn-secondary text-sm mt-2 inline-flex cursor-pointer">
              <Upload className="w-4 h-4" />
              {uploading ? 'جاري الرفع...' : 'تغيير الشعار'}
              <input type="file" accept="image/*" className="hidden" onChange={uploadLogo} disabled={uploading} />
            </label>
          </div>
        </div>

        <form onSubmit={saveName} className="space-y-3 border-t border-slate-100 dark:border-slate-700 pt-5">
          <label className="label flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-400" />
            اسم الشركة (يظهر في النظام كله)
          </label>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: شركة النور للتوزيع"
          />
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? 'جاري الحفظ...' : 'حفظ الاسم'}
          </button>
        </form>
      </div>

      {/* Backup / Restore / Wipe — admin only */}
      {isAdmin && (
        <div className="card p-6 space-y-5">
          <h2 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Database className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            النسخ الاحتياطي والبيانات
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            احفظ نسخة من كل البيانات (أصناف، فواتير، عملاء، موردين، جلسات الدرج…) واستعدها عند الحاجة.
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={doBackup}
              disabled={backingUp}
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              {backingUp ? 'جاري التحميل...' : 'تنزيل نسخة احتياطية'}
            </button>

            <label className="btn-secondary flex-1 flex items-center justify-center gap-2 cursor-pointer">
              <UploadCloud className="w-4 h-4" />
              {restoring ? 'جاري الاستعادة...' : 'استعادة من ملف'}
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={doRestore}
                disabled={restoring}
              />
            </label>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-700 pt-5">
            {!showWipe ? (
              <button
                type="button"
                onClick={() => setShowWipe(true)}
                className="text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                حذف كل البيانات
              </button>
            ) : (
              <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 p-4 space-y-3">
                <div className="flex items-start gap-2 text-red-800 dark:text-red-300">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-semibold">تحذير: حذف نهائي</p>
                    <p className="mt-1">
                      سيتم حذف الأصناف والفواتير والعملاء والموردين وجلسات الدرج.
                      المستخدمون لن يُحذفوا. اكتب <code className="bg-red-100 dark:bg-red-900/40 px-1 rounded">DELETE_COMPANY_DATA</code> للتأكيد.
                    </p>
                  </div>
                </div>
                <input
                  className="input border-red-300 dark:border-red-700 focus:ring-red-400"
                  value={wipeConfirm}
                  onChange={(e) => setWipeConfirm(e.target.value)}
                  placeholder="DELETE_COMPANY_DATA"
                  dir="ltr"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={doWipe}
                    disabled={wiping || wipeConfirm !== 'DELETE_COMPANY_DATA'}
                    className="btn-primary bg-red-600 hover:bg-red-700 flex-1 disabled:opacity-50"
                  >
                    {wiping ? 'جاري الحذف...' : 'تأكيد الحذف'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowWipe(false); setWipeConfirm(''); }}
                    className="btn-secondary"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;
