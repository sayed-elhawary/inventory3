import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api/axios';
import { ArrowRight, Wallet, PlusCircle, MinusCircle } from 'lucide-react';
import toast from 'react-hot-toast';

const ClientStatement = () => {
  const { id } = useParams();
  const [client, setClient] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [txType, setTxType] = useState('credit'); // credit = تسديد
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchStatement = async () => {
    try {
      const { data } = await api.get(`/clients/${id}/statement`);
      setClient(data.client);
      setTransactions(data.transactions);
    } catch {
      toast.error('فشل تحميل كشف الحساب');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatement();
  }, [id]);

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 2,
    }).format(n || 0);

  const formatDate = (d) =>
    new Date(d).toLocaleString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) {
      toast.error('أدخل مبلغاً صحيحاً');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/clients/${id}/transaction`, {
        type: txType,
        amount: Number(amount),
        note: note.trim(),
      });
      toast.success(txType === 'credit' ? 'تم تسجيل التسديد' : 'تم تسجيل المبلغ');
      setAmount('');
      setNote('');
      setShowForm(false);
      await fetchStatement();
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشلت العملية');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!client) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-slate-500 dark:text-slate-400">العميل غير موجود</p>
        <Link to="/clients" className="btn-primary mt-4 inline-flex">
          العودة للعملاء
        </Link>
      </div>
    );
  }

  const overLimit = client.currentBalance > client.invoiceLimit && client.invoiceLimit > 0;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link
        to="/clients"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 mb-6"
      >
        <ArrowRight className="w-4 h-4" />
        العودة للعملاء
      </Link>

      {/* Client header card */}
      <div className="card p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-slate-400 mb-1">{client.serialNumber}</p>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{client.name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {client.phone}
              {client.phone2 ? ` · ${client.phone2}` : ''}
            </p>
            {client.address && (
              <p className="text-sm text-slate-400 mt-0.5">{client.address}</p>
            )}
          </div>
          <div className="text-left sm:text-right space-y-1">
            <div>
              <p className="text-xs text-slate-400">الرصيد الحالي</p>
              <p
                className={`text-2xl font-bold ${
                  client.currentBalance > 0
                    ? 'text-red-600 dark:text-red-400'
                    : client.currentBalance < 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-800 dark:text-slate-100'
                }`}
              >
                {formatMoney(client.currentBalance)}
              </p>
              <p className="text-xs text-slate-400">
                {client.currentBalance > 0 ? 'عليه' : client.currentBalance < 0 ? 'له' : 'صفر'}
              </p>
            </div>
            <div className="pt-2">
              <p className="text-xs text-slate-400">حد الفواتير</p>
              <p className="font-semibold text-slate-700 dark:text-slate-300">{formatMoney(client.invoiceLimit)}</p>
              {overLimit && (
                <span className="inline-block mt-1 text-xs bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-md font-medium">
                  تجاوز الليمت
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-3 mb-6">
        <button
          onClick={() => {
            setTxType('credit');
            setShowForm(true);
          }}
          className="btn-primary"
        >
          <Wallet className="w-4 h-4" />
          تسديد
        </button>
        <button
          onClick={() => {
            setTxType('debit');
            setShowForm(true);
          }}
          className="btn-secondary"
        >
          <PlusCircle className="w-4 h-4" />
          إضافة مديونية (فاتورة)
        </button>
      </div>

      {/* Transaction form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="card p-5 mb-6 space-y-4">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">
            {txType === 'credit' ? 'تسجيل تسديد' : 'إضافة مديونية'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">المبلغ *</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="input"
                placeholder="0.00"
                min="0.01"
                step="0.01"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label">ملاحظة</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="input"
                placeholder="اختياري"
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'جاري الحفظ...' : 'تأكيد'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-secondary"
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      {/* Transactions list */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700">
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">حركات كشف الحساب</h2>
        </div>
        {transactions.length === 0 ? (
          <div className="p-12 text-center text-slate-400">لا توجد حركات بعد</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="text-right font-medium px-5 py-3">التاريخ</th>
                  <th className="text-right font-medium px-5 py-3">النوع</th>
                  <th className="text-right font-medium px-5 py-3">المبلغ</th>
                  <th className="text-right font-medium px-5 py-3">ملاحظة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {transactions.map((tx) => (
                  <tr key={tx._id}>
                    <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400 text-xs">{formatDate(tx.createdAt)}</td>
                    <td className="px-5 py-3.5">
                      {tx.type === 'credit' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <MinusCircle className="w-3.5 h-3.5" />
                          تسديد
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                          <PlusCircle className="w-3.5 h-3.5" />
                          مديونية
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-semibold">{formatMoney(tx.amount)}</td>
                    <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">{tx.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ClientStatement;
