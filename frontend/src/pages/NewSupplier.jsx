import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { Truck } from 'lucide-react';
import toast from 'react-hot-toast';

const NewSupplier = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    phone2: '',
    address: '',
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
      const { data } = await api.post('/suppliers', {
        name: form.name.trim(),
        phone: form.phone.trim(),
        phone2: form.phone2.trim(),
        address: form.address.trim(),
      });
      toast.success(`تم إنشاء المورد ${data.serialNumber}`);
      navigate('/suppliers');
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.msg ||
        'فشل حفظ المورد';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Truck className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          إضافة مورد جديد
        </h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">المسلسل يُنشأ تلقائياً (مثل SP-26-00001)</p>
      </div>

      <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-5">
        <div>
          <label className="label">اسم المورد *</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            className="input"
            placeholder="اسم الشركة أو المورد"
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

        <div className="flex flex-col-reverse sm:flex-row gap-3 pt-4 border-t border-slate-100 dark:border-slate-700">
          <button type="button" onClick={() => navigate(-1)} className="btn-secondary flex-1 sm:flex-none">
            إلغاء
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? (
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Truck className="w-4 h-4" />
                حفظ المورد
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default NewSupplier;
