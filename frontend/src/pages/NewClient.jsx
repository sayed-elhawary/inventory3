import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';

const NewClient = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    phone2: '',
    address: '',
    invoiceLimit: '',
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      toast.error('الاسم ورقم التليفون مطلوبان');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/clients', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        phone2: form.phone2.trim(),
        address: form.address.trim(),
        invoiceLimit: Number(form.invoiceLimit) || 0,
      });
      toast.success(`تم إنشاء العميل ${data.serialNumber}`);
      navigate('/clients');
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.msg ||
        'فشل حفظ العميل';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <UserPlus className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          إضافة عميل جديد
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">المسلسل يُنشأ تلقائياً (مثل CL-26-00001)</p>
      </div>

      <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-5">
        <div>
          <label className="label">اسم العميل *</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            className="input"
            placeholder="الاسم الكامل"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">رقم التليفون *</label>
            <input
              type="tel"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              className="input"
              placeholder="01xxxxxxxxx"
              required
            />
          </div>
          <div>
            <label className="label">رقم تليفون آخر (اختياري)</label>
            <input
              type="tel"
              name="phone2"
              value={form.phone2}
              onChange={handleChange}
              className="input"
              placeholder="01xxxxxxxxx"
            />
          </div>
        </div>

        <div>
          <label className="label">العنوان</label>
          <textarea
            name="address"
            value={form.address}
            onChange={handleChange}
            className="input min-h-[80px] resize-y"
            placeholder="العنوان بالكامل"
          />
        </div>

        <div>
          <label className="label">حد الفواتير (الليمت) *</label>
          <input
            type="number"
            name="invoiceLimit"
            value={form.invoiceLimit}
            onChange={handleChange}
            className="input"
            placeholder="0"
            min="0"
            step="1"
            required
          />
          <p className="text-xs text-slate-400 mt-1">
            أقصى مبلغ فواتير مسموح به للعميل — مش هيقدر يعديه
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4 border-t border-slate-100 dark:border-slate-700">
          <button type="button" onClick={() => navigate(-1)} className="btn-secondary flex-1 sm:flex-none">
            إلغاء
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                حفظ العميل
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default NewClient;
