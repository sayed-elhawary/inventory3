import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import {
  RotateCcw,
  Trash2,
  Wallet,
  Clock,
  Search,
  Calendar,
  Receipt,
  User,
  Phone,
  ChevronLeft,
  ChevronDown,
  ArrowLeft,
  Package,
  AlertCircle,
} from 'lucide-react';
import { formatMoney } from '../utils/date';
import toast from 'react-hot-toast';

const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('ar-EG', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const SaleReturn = () => {
  const navigate = useNavigate();

  // قائمة الفواتير
  const [invoices, setInvoices] = useState([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // الفاتورة المختارة
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  // الأصناف المرتجعة: { [productId]: { productId, name, unitName, unitFactor, unitPrice, maxQty, quantity, reason } }
  const [returnItems, setReturnItems] = useState({});

  // الاسترداد
  const [refundMode, setRefundMode] = useState('cash');
  const [refundAmount, setRefundAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  /* ---------- تحميل الفواتير ---------- */
  const fetchInvoices = async () => {
    setLoadingInvoices(true);
    try {
      const params = {};
      if (from) params.from = from;
      if (to) params.to = to;
      if (search.trim()) params.q = search.trim();
      const { data } = await api.get('/invoices/sale/returnable', { params });
      setInvoices(Array.isArray(data) ? data : []);
    } catch {
      toast.error('فشل تحميل الفواتير');
    } finally {
      setLoadingInvoices(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- اختيار فاتورة ---------- */
  const selectInvoice = (inv) => {
    setSelectedInvoice(inv);
    setReturnItems({});
    setRefundMode('cash');
    setRefundAmount('');
    setNotes('');
  };

  const goBackToList = () => {
    setSelectedInvoice(null);
    setReturnItems({});
  };

  /* ---------- تعديل كمية الإرجاع ---------- */
  const setItemQty = (productId, value) => {
    if (!selectedInvoice) return;
    const it = selectedInvoice.items.find((x) => String(x.product) === String(productId));
    if (!it) return;
    const max = Number(it.remainingQty) || 0;
    let num = value === '' ? '' : Number(value);
    if (num !== '' && (isNaN(num) || num < 0)) num = '';
    if (num !== '' && num > max) {
      num = max;
      toast.error(`الحد الأقصى ${max} ${it.unitName || ''}`);
    }
    setReturnItems((prev) => {
      const next = { ...prev };
      if (num === '' || num === 0) {
        delete next[productId];
      } else {
        next[productId] = {
          productId,
          name: it.productName,
          unitName: it.unitName || '',
          unitFactor: it.unitFactor || 1,
          unitPrice: it.unitPrice,
          maxQty: max,
          quantity: num,
          reason: next[productId]?.reason || '',
        };
      }
      return next;
    });
  };

  const setItemReason = (productId, reason) => {
    setReturnItems((prev) => {
      if (!prev[productId]) return prev;
      return { ...prev, [productId]: { ...prev[productId], reason } };
    });
  };

  const toggleItem = (item) => {
    if (!item || Number(item.remainingQty) <= 0) {
      toast.error('لا توجد كمية متبقية لهذا الصنف');
      return;
    }
    setItemQty(item.product, item.remainingQty);
  };

  /* ---------- الإجمالي ---------- */
  const itemsTotal = useMemo(() => {
    return Object.values(returnItems).reduce((sum, it) => {
      // total = enteredQuantity * unitPrice (بنفس منطق الباك إند)
      const baseQty = Number(it.quantity) / (Number(it.unitFactor) || 1);
      const lineTotal = Number(it.quantity) * Number(it.unitPrice);
      return sum + lineTotal;
    }, 0);
  }, [returnItems]);

  const returnedItemsCount = Object.keys(returnItems).length;

  /* ---------- الاسترداد المحسوب ---------- */
  const hasClient = !!selectedInvoice?.client;
  const computedRefund = (() => {
    if (!hasClient) return itemsTotal; // عميل نقدي → كاش كامل
    if (refundMode === 'cash') return itemsTotal;
    if (refundMode === 'credit') return 0;
    return Math.min(Math.max(Number(refundAmount) || 0, 0), itemsTotal);
  })();

  /* ---------- الحفظ ---------- */
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedInvoice) return toast.error('اختر فاتورة أولاً');
    if (!returnedItemsCount) return toast.error('اختر صنفاً واحداً على الأقل للإرجاع');
    if (computedRefund > itemsTotal) return toast.error('المبلغ المسترد يتجاوز إجمالي المرتجع');

    setLoading(true);
    try {
      const items = Object.values(returnItems).map((it) => ({
        productId: it.productId,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
        unitName: it.unitName,
        unitFactor: it.unitFactor,
        reason: it.reason || '',
      }));

      await api.post('/invoices/sale-return', {
        originalInvoiceId: selectedInvoice._id,
        clientId: selectedInvoice.client?._id || undefined,
        customerName: selectedInvoice.customerName,
        items,
        refundAmount: computedRefund,
        notes,
      });

      toast.success('تم حفظ مرتجع البيع');
      navigate('/invoices');
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل الحفظ');
    } finally {
      setLoading(false);
    }
  };

  /* ============================================================
   *  العرض
   * ============================================================ */
  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <RotateCcw className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          مرتجع بيع
        </h1>
        {selectedInvoice && (
          <button
            type="button"
            onClick={goBackToList}
            className="btn-secondary text-sm"
          >
            <ArrowLeft className="w-4 h-4" /> رجوع لقائمة الفواتير
          </button>
        )}
      </div>

      {!selectedInvoice ? (
        /* ===================== قائمة الفواتير ===================== */
        <>
          {/* فلاتر */}
          <div className="card p-4 mb-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-3 relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  className="input pr-10"
                  placeholder="ابحث برقم الفاتورة / العميل / الصنف / الباركود..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchInvoices()}
                />
              </div>
              <div>
                <label className="label text-xs">من تاريخ</label>
                <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <label className="label text-xs">إلى تاريخ</label>
                <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
              <div className="flex items-end">
                <button type="button" onClick={fetchInvoices} className="btn-primary w-full">
                  <Search className="w-4 h-4" /> بحث
                </button>
              </div>
            </div>
          </div>

          {loadingInvoices ? (
            <div className="flex justify-center py-20">
              <div className="w-10 h-10 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
            </div>
          ) : invoices.length === 0 ? (
            <div className="card p-16 text-center">
              <Receipt className="w-14 h-14 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500 mb-2">لا توجد فواتير بيع قابلة للإرجاع</p>
              <p className="text-xs text-slate-400">الفواتير اللي اتسجل عليها مرتجع كامل مش هتظهر هنا</p>
            </div>
          ) : (
            <div className="space-y-3">
              {invoices.map((inv) => (
                <div key={inv._id} className="card p-4 hover:shadow-soft transition-shadow">
                  <div className="flex flex-col md:flex-row md:items-center gap-4">
                    {/* بيانات الفاتورة */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-mono text-sm text-slate-500 dark:text-slate-400">{inv.serialNumber}</span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300">
                          {inv.paymentStatus === 'paid' ? 'مدفوعة' : inv.paymentStatus === 'partial' ? 'مدفوعة جزئياً' : 'آجلة'}
                        </span>
                        {inv.hasReturnable && (
                          <span className="text-xs px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                            {inv.returnableCount} صنف قابل للإرجاع
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 flex-wrap text-sm text-slate-700 dark:text-slate-200">
                        <span className="flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          {inv.client?.name || inv.customerName}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {formatDateTime(inv.createdAt)}
                        </span>
                      </div>
                    </div>

                    {/* مبالغ */}
                    <div className="grid grid-cols-3 gap-3 text-center text-sm">
                      <div>
                        <p className="text-xs text-slate-400">الإجمالي</p>
                        <p className="font-semibold">{formatMoney(inv.total)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">المدفوع</p>
                        <p className="font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(inv.paidAmount)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">المتبقي</p>
                        <p className="font-semibold text-amber-600 dark:text-amber-400">{formatMoney(inv.remainingAmount)}</p>
                      </div>
                    </div>

                    {/* زر */}
                    <button
                      type="button"
                      onClick={() => selectInvoice(inv)}
                      disabled={!inv.hasReturnable}
                      className={`${inv.hasReturnable ? 'btn-primary' : 'btn-secondary opacity-50 cursor-not-allowed'} text-sm whitespace-nowrap`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      اختيار للارتجاع
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        /* ===================== تفاصيل الفاتورة ===================== */
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* بيانات الفاتورة */}
          <div className="card p-5">
            <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
              <div>
                <p className="text-xs text-slate-400">فاتورة رقم</p>
                <p className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">{selectedInvoice.serialNumber}</p>
              </div>
              <div className="text-left">
                <p className="text-xs text-slate-400 flex items-center gap-1 justify-end">
                  <Calendar className="w-3.5 h-3.5" /> التاريخ والوقت
                </p>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{formatDateTime(selectedInvoice.createdAt)}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm border-t border-slate-100 dark:border-slate-700 pt-3">
              <div>
                <p className="text-xs text-slate-400">العميل</p>
                <p className="font-medium">{selectedInvoice.client?.name || selectedInvoice.customerName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">الإجمالي</p>
                <p className="font-medium">{formatMoney(selectedInvoice.total)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">المدفوع</p>
                <p className="font-medium text-emerald-600">{formatMoney(selectedInvoice.paidAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">المتبقي</p>
                <p className="font-medium text-amber-600">{formatMoney(selectedInvoice.remainingAmount)}</p>
              </div>
            </div>
          </div>

          {/* أصناف الفاتورة */}
          <div className="card overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Package className="w-4 h-4" /> أصناف الفاتورة
              </h3>
              <p className="text-xs text-slate-500">
                {returnedItemsCount > 0 ? `${returnedItemsCount} صنف محدد للإرجاع` : 'اختر الكميات المرتجعة'}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="text-right px-4 py-2.5 font-medium">الصنف</th>
                    <th className="text-right px-4 py-2.5 font-medium w-32">المباع</th>
                    <th className="text-right px-4 py-2.5 font-medium w-32">مرتجع سابقاً</th>
                    <th className="text-right px-4 py-2.5 font-medium w-32">متاح للإرجاع</th>
                    <th className="text-right px-4 py-2.5 font-medium w-32">كمية الإرجاع</th>
                    <th className="text-right px-4 py-2.5 font-medium w-28">سعر</th>
                    <th className="text-right px-4 py-2.5 font-medium">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {selectedInvoice.items.map((it) => {
                    const sel = returnItems[it.product];
                    const disabled = Number(it.remainingQty) <= 0;
                    const selected = !!sel;
                    return (
                      <tr
                        key={it.product}
                        className={`${selected ? 'bg-emerald-50/50 dark:bg-emerald-900/10' : ''} ${disabled ? 'opacity-50' : ''}`}
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => (selected ? setItemQty(it.product, '') : toggleItem(it))}
                              disabled={disabled}
                              className="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                            />
                            <div>
                              <p className="font-medium text-slate-800 dark:text-slate-100">{it.productName}</p>
                              <p className="text-xs text-slate-400 font-mono">{it.productSerial}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {Number(it.enteredQuantity || it.quantity).toFixed(2)} {it.unitName || ''}
                        </td>
                        <td className="px-4 py-2.5 text-red-600">{Number(it.returnedQty || 0).toFixed(2)} {it.unitName || ''}</td>
                        <td className="px-4 py-2.5 font-medium text-emerald-600">{Number(it.remainingQty).toFixed(2)} {it.unitName || ''}</td>
                        <td className="px-4 py-2.5">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            max={it.remainingQty}
                            value={sel?.quantity ?? ''}
                            onChange={(e) => setItemQty(it.product, e.target.value)}
                            disabled={disabled}
                            className="input py-1 text-center no-spinner w-24"
                            placeholder="0"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {formatMoney(it.unitPrice)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                          {sel ? formatMoney(Number(sel.quantity) * Number(it.unitPrice)) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* أسباب الإرجاع (اختياري) */}
          {returnedItemsCount > 0 && (
            <div className="card p-5">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> أسباب الإرجاع (اختياري)
              </h3>
              <div className="space-y-2">
                {Object.values(returnItems).map((it) => (
                  <div key={it.productId} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                    <span className="text-sm text-slate-700 dark:text-slate-200">
                      {it.name} <span className="text-xs text-slate-400">({it.quantity} {it.unitName})</span>
                    </span>
                    <input
                      className="input sm:col-span-2 text-sm"
                      placeholder="سبب الإرجاع (تالف / خطأ في الطلب / ...)"
                      value={it.reason}
                      onChange={(e) => setItemReason(it.productId, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* الاسترداد */}
          <div className="card p-5 space-y-4">
            <div>
              <label className="label mb-2">طريقة الاسترداد</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setRefundMode('cash')}
                  disabled={!hasClient}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-sm font-medium transition ${
                    refundMode === 'cash' || !hasClient
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Wallet className="w-4 h-4" /> كاش كامل
                </button>
                <button
                  type="button"
                  onClick={() => setRefundMode('credit')}
                  disabled={!hasClient}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-sm font-medium transition ${
                    refundMode === 'credit' && hasClient
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  } ${!hasClient ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                  <Clock className="w-4 h-4" /> آجل (خصم من الرصيد)
                </button>
                <button
                  type="button"
                  onClick={() => setRefundMode('partial')}
                  disabled={!hasClient}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-sm font-medium transition ${
                    refundMode === 'partial' && hasClient
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  } ${!hasClient ? 'opacity-40 cursor-not-allowed' : ''}`}
                >
                  مبلغ مخصص
                </button>
              </div>
            </div>

            {!hasClient && (
              <div className="rounded-lg p-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 text-xs">
                عميل نقدي — المبلغ المسترد كاش كامل ({formatMoney(itemsTotal)}) وسيتم خصمه من الدرج.
              </div>
            )}

            {hasClient && refundMode === 'partial' && (
              <div>
                <label className="label">المبلغ المسترد نقداً</label>
                <input
                  className="input no-spinner"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="0"
                />
                <p className="text-xs text-slate-400 mt-1">
                  الباقي ({formatMoney(itemsTotal - (Number(refundAmount) || 0))}) هيتم خصمه من رصيد العميل الآجل.
                </p>
              </div>
            )}

            {hasClient && refundMode === 'credit' && (
              <div className="rounded-lg p-3 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 text-xs">
                المبلغ كامل ({formatMoney(itemsTotal)}) هيتم خصمه من رصيد العميل. الدرج لن يتأثر.
              </div>
            )}

            <div>
              <label className="label">ملاحظات</label>
              <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>

            <div className="flex flex-wrap gap-4 items-center pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex-1"></div>
              <div className="text-sm space-y-1 text-right">
                <p className="text-slate-500 dark:text-slate-400">إجمالي المرتجع</p>
                <p className="font-bold text-lg">{formatMoney(itemsTotal)}</p>
              </div>
              <div className="text-sm space-y-1 text-right">
                <p className="text-slate-500 dark:text-slate-400">المسترد كاش</p>
                <p className="font-bold text-lg text-emerald-600 dark:text-emerald-400">{formatMoney(computedRefund)}</p>
              </div>
              <div className="text-sm space-y-1 text-right">
                <p className="text-slate-500 dark:text-slate-400">خصم من الرصيد</p>
                <p className="font-bold text-lg text-amber-600 dark:text-amber-400">{formatMoney(itemsTotal - computedRefund)}</p>
              </div>
            </div>
          </div>

          <button type="submit" disabled={loading || !returnedItemsCount} className="btn-primary w-full">
            {loading ? '...' : `حفظ مرتجع البيع (${returnedItemsCount} صنف)`}
          </button>
        </form>
      )}
    </div>
  );
};

export default SaleReturn;
