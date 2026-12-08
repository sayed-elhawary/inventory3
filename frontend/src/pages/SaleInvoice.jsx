import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { Receipt, Plus, Trash2, ScanBarcode, Search } from 'lucide-react';
import ProductGrid from '../components/ProductGrid';
import toast from 'react-hot-toast';

const SaleInvoice = () => {
  const navigate = useNavigate();
  const barcodeRef = useRef(null);

  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [saleType, setSaleType] = useState('cash'); // cash | client
  const [clientId, setClientId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [items, setItems] = useState([]);
  const [paidAmount, setPaidAmount] = useState('');
  const [discount, setDiscount] = useState('');
  const [notes, setNotes] = useState('');
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  // عشان نعرف لو المستخدم عدّل المدفوع يدويًا (للعميل النقدي)
  const [paidManuallyEdited, setPaidManuallyEdited] = useState(false);
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseId, setWarehouseId] = useState('');

  useEffect(() => {
    api.get('/warehouses').then(({data}) => { setWarehouses(data.filter(w => w.isActive)); const d=data.find(w=>w.isDefault&&w.isActive); if(d)setWarehouseId(d._id); }).catch(() => {});
  }, []);

  useEffect(() => {
    Promise.all([api.get('/clients'), api.get('/products')])
      .then(([c, p]) => {
        setClients(c.data);
        setProducts(p.data);
      })
      .catch(() => toast.error('فشل تحميل البيانات'));
  }, []);

  const selectedClient = clients.find((c) => c._id === clientId);

  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const disc = Number(discount) || 0;
  const total = Math.max(0, subtotal - disc);
  const paid = Number(paidAmount) || 0;
  const remaining = Math.max(0, total - paid);

  // للعميل النقدي: المدفوع = المبلغ الكامل تلقائيًا (إلا لو المستخدم عدّله يدويًا)
  useEffect(() => {
    if (saleType === 'cash' && !paidManuallyEdited) {
      setPaidAmount(total > 0 ? String(total) : '');
    }
  }, [total, saleType, paidManuallyEdited]);

  // لو غيّر نوع البيع لعميل نقدي من جديد → نرجع للوضع التلقائي
  useEffect(() => {
    if (saleType === 'cash') {
      setPaidManuallyEdited(false);
      setPaidAmount(total > 0 ? String(total) : '');
    } else {
      // عميل مسجل: المدفوع يبدأ فاضي (دفع جزئي مسموح)
      setPaidAmount('');
      setPaidManuallyEdited(false);
    }
  }, [saleType]);

  const getProductUnits = (product) =>
    Array.isArray(product.units) && product.units.length
      ? product.units
      : [{ name: product.packagingType || 'وحدة', factor: 1 }];

  const addProduct = (product, qty = 1) => {
    if ((product.currentBalance || 0) <= 0) {
      toast.error(`الصنف نفد — تم تسجيله في كشكول النواقص: ${product.name}`);
      return;
    }
    const baseUnit = getProductUnits(product).find((u) => Number(u.factor) === 1) || getProductUnits(product)[0];
    const unitPrice = (Number(product.sellingPrice) || 0) / Number(baseUnit.factor || 1);
    setItems((prev) => {
      const exists = prev.find((i) => i.productId === product._id);
      if (exists) {
        const newQty = Number(exists.quantity) + qty;
        if (newQty / Number(exists.unitFactor || 1) > product.currentBalance + 1e-9) {
          toast.error(`الرصيد المتاح: ${product.currentBalance} ${product.packagingType || ''}`);
          return prev;
        }
        return prev.map((i) => i.productId === product._id
          ? { ...i, quantity: newQty, total: newQty * i.unitPrice } : i);
      }
      return [...prev, {
        productId: product._id, name: product.name, serial: product.serialNumber,
        barcode: product.barcode || '', stock: product.currentBalance,
        units: getProductUnits(product), unitName: baseUnit.name,
        unitFactor: Number(baseUnit.factor || 1), quantity: qty,
        unitPrice, total: qty * unitPrice,
      }];
    });
  };

  const handleBarcode = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const code = barcode.trim();
      if (!code) return;
      const product = products.find((p) => p.barcode === code || p.serialNumber === code);
      if (product) {
        addProduct(product);
        toast.success('تم إضافة: ' + product.name);
        setBarcode('');
      } else {
        toast.error('صنف غير موجود بهذا الباركود');
      }
    }
  };

  const updateItem = (index, field, value) => {
    setItems((prev) => prev.map((item, i) => {
      if (i !== index) return item;
      if (field === 'unitName') {
        const selected = item.units.find((u) => u.name === value);
        if (!selected) return item;
        const product = products.find((p) => p._id === item.productId);
        const price = (Number(product?.sellingPrice) || 0) / Number(selected.factor);
        return { ...item, unitName: selected.name, unitFactor: Number(selected.factor),
          unitPrice: price, total: (Number(item.quantity) || 0) * price };
      }
      if (value === '' || value === '-') return { ...item, [field]: value, total: 0 };
      const num = Number(value);
      if (!Number.isFinite(num)) return item;
      const updated = { ...item, [field]: num };
      if (field === 'quantity' && num / Number(item.unitFactor || 1) > Number(item.stock || 0) + 1e-9) {
        toast.error(`الرصيد المتاح: ${item.stock} ${products.find((p) => p._id === item.productId)?.packagingType || ''}`);
        return item;
      }
      updated.total = (Number(updated.quantity) || 0) * (Number(updated.unitPrice) || 0);
      return updated;
    }));
  };

  const removeItem = (index) => setItems((prev) => prev.filter((_, i) => i !== index));

  const filteredProducts = products.filter(
    (p) =>
      (!productSearch ||
        p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
        p.barcode?.includes(productSearch) ||
        p.serialNumber?.toLowerCase().includes(productSearch.toLowerCase())) &&
      (p.currentBalance || 0) > 0
  );

  const resetForm = () => {
    setItems([]);
    setPaidAmount('');
    setDiscount('');
    setNotes('');
    setCustomerName('');
    setClientId('');
    setBarcode('');
    setProductSearch('');
    setPaidManuallyEdited(false);
    // نفضل على عميل نقدي عشان أسرع للبيع التالي
    setSaleType('cash');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!items.length) {
      toast.error('أضف صنفاً واحداً على الأقل');
      return;
    }
    if (saleType === 'client' && !clientId) {
      toast.error('اختر العميل');
      return;
    }

    // للعميل النقدي: لو المدفوع فاضي نستخدم الإجمالي
    let finalPaid = paid;
    if (saleType === 'cash') {
      finalPaid = paid > 0 ? paid : total;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/invoices/sale', {
        clientId: saleType === 'client' ? clientId : undefined,
        warehouseId: warehouseId || undefined,
        customerName: saleType === 'cash' ? customerName.trim() || 'عميل نقدي' : undefined,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          unitName: i.unitName,
          unitFactor: Number(i.unitFactor || 1),
          unitPrice: Number(i.unitPrice),
        })),
        paidAmount: finalPaid,
        discount: disc,
        notes,
      });
      toast.success('تم حفظ فاتورة البيع ' + data.serialNumber);

      // نحدّث رصيد المنتجات محليًا عشان المبيعات التالية
      setProducts((prev) =>
        prev.map((p) => {
          const sold = items.find((i) => i.productId === p._id);
          if (!sold) return p;
          return { ...p, currentBalance: Math.max(0, Number(((p.currentBalance || 0) - (Number(sold.quantity) / Number(sold.unitFactor || 1))).toFixed(6))) };
        })
      );

      // مش بنحوّل لصفحة كل الفواتير — بنصفّر الفورم ونفضل هنا
      resetForm();
      barcodeRef.current?.focus();
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل حفظ الفاتورة');
    } finally {
      setLoading(false);
    }
  };

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP', maximumFractionDigits: 2 }).format(n || 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Receipt className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          فاتورة بيع
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          بيع لعميل مسجل أو عميل نقدي — العميل النقدي يُدفع بالكامل تلقائيًا
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {warehouses.length > 0 && <div className="card p-4"><label className="label">المخزن الذي ستتم عليه الحركة<select className="input mt-1" value={warehouseId} onChange={e=>setWarehouseId(e.target.value)}><option value="">المخزن الافتراضي</option>{warehouses.map(w=><option key={w._id} value={w._id}>{w.name}{w.isDefault?' (افتراضي)':''}</option>)}</select></label></div>}
        {/* Customer type */}
        <div className="card p-5 space-y-4">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => { setSaleType('cash'); setClientId(''); }}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium border transition-colors ${
                saleType === 'cash'
                  ? 'bg-primary-50 border-primary-300 text-primary-700 dark:bg-primary-900/40 dark:border-primary-600 dark:text-primary-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              عميل نقدي / غير مسجل
            </button>
            <button
              type="button"
              onClick={() => setSaleType('client')}
              className={`flex-1 py-2.5 rounded-lg text-sm font-medium border transition-colors ${
                saleType === 'client'
                  ? 'bg-primary-50 border-primary-300 text-primary-700 dark:bg-primary-900/40 dark:border-primary-600 dark:text-primary-300'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              عميل مسجل
            </button>
          </div>

          {saleType === 'cash' ? (
            <div>
              <label className="label">اسم العميل (اختياري)</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="input"
                placeholder="عميل نقدي"
              />
            </div>
          ) : (
            <div>
              <label className="label">اختر العميل *</label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="input"
                required
              >
                <option value="">— اختر العميل —</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.serialNumber} — {c.name} (رصيد: {c.currentBalance} | ليمت: {c.invoiceLimit})
                  </option>
                ))}
              </select>
              {selectedClient && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  الرصيد الحالي: {formatMoney(selectedClient.currentBalance)} · حد الفواتير: {formatMoney(selectedClient.invoiceLimit)}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Barcode */}
        <div className="card p-5 space-y-4">
          <div>
            <label className="label flex items-center justify-between">
              <span>مسح باركود الصنف</span>
              <button type="button" onClick={() => barcodeRef.current?.focus()} className="text-xs text-primary-600 dark:text-primary-400 font-medium flex items-center gap-1">
                <ScanBarcode className="w-3.5 h-3.5" /> تفعيل الماسح
              </button>
            </label>
            <div className="relative">
              <input
                ref={barcodeRef}
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={handleBarcode}
                className="input font-mono tracking-wider pl-10"
                placeholder="امسح الباركود واضغط Enter..."
              />
              <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            </div>
          </div>

          <div>
            <label className="label">أو ابحث واختر صنف (المتاح فقط)</label>
            <div className="relative mb-2">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="input pr-10"
                placeholder="بحث..."
              />
            </div>
            {productSearch && (
              <div className="border border-slate-200 dark:border-slate-600 rounded-lg max-h-40 overflow-y-auto">
                {filteredProducts.slice(0, 8).map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => {
                      addProduct(p);
                      setProductSearch('');
                      toast.success('تم إضافة: ' + p.name);
                    }}
                    className="w-full text-right px-3 py-2 text-sm hover:bg-primary-50 dark:hover:bg-primary-900/30 flex justify-between gap-2"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-100">{p.name}</span>
                    <span className="text-xs text-slate-400">رصيد: {p.currentBalance}</span>
                  </button>
                ))}
                {filteredProducts.length === 0 && (
                  <p className="px-3 py-2 text-sm text-slate-400">لا توجد أصناف متاحة</p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="card p-5">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">الأصناف المتاحة (صورة + رصيد)</p>
          <ProductGrid
            products={productSearch ? filteredProducts : products.filter((p) => (p.currentBalance || 0) > 0)}
            onSelect={(p) => {
              addProduct(p);
              toast.success('تم إضافة: ' + p.name);
            }}
            showStock
          />
        </div>

        {/* Items */}
        <div className="card overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700 font-semibold text-slate-900 dark:text-slate-100">
            أصناف الفاتورة ({items.length})
          </div>
          {items.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm">امسح باركود أو ابحث عن صنف</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="text-right font-medium px-4 py-2.5">الصنف</th>
                    <th className="text-right font-medium px-4 py-2.5 w-24">الكمية</th>
                    <th className="text-right font-medium px-4 py-2.5 w-28">سعر البيع</th>
                    <th className="text-right font-medium px-4 py-2.5 w-28">الإجمالي</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {items.map((item, idx) => (
                    <tr key={item.productId}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.name}</p>
                        <p className={`text-xs font-medium ${
                          (item.stock || 0) <= 0 ? 'text-red-600 dark:text-red-400' :
                          (item.stock || 0) <= 5 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}>
                          الرصيد الحالي: {item.stock} {products.find((p) => p._id === item.productId)?.packagingType || ''}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 space-y-1">
                        <select value={item.unitName} onChange={(e) => updateItem(idx, 'unitName', e.target.value)} className="input py-1.5">
                          {item.units.map((u) => <option key={u.name} value={u.name}>{u.name}</option>)}
                        </select>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.quantity}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === '' || /^\d*\.?\d*$/.test(v)) {
                              updateItem(idx, 'quantity', v);
                            }
                          }}
                          className="input py-1.5 text-center no-spinner"
                          placeholder="0"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="py-1.5 text-center font-medium text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-600">
                          {formatMoney(item.unitPrice)}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{formatMoney(item.total)}</td>
                      <td className="px-2 py-2.5">
                        <button type="button" onClick={() => removeItem(idx)} className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Payment */}
        <div className="card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">خصم</label>
              <input
                type="text"
                inputMode="decimal"
                value={discount}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '' || /^\d*\.?\d*$/.test(v)) setDiscount(v);
                }}
                className="input no-spinner"
                placeholder="0"
              />
            </div>
            <div>
              <label className="label">
                المدفوع الآن
                {saleType === 'cash' ? (
                  <span className="text-emerald-600 dark:text-emerald-400 text-xs mr-1">(يُملأ تلقائيًا بالكامل)</span>
                ) : (
                  <span className="text-slate-400 text-xs mr-1">(يمكن دفع جزء)</span>
                )}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={paidAmount}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '' || /^\d*\.?\d*$/.test(v)) {
                    setPaidAmount(v);
                    if (saleType === 'cash') setPaidManuallyEdited(true);
                  }
                }}
                className="input no-spinner"
                placeholder={saleType === 'cash' ? String(total || 0) : '0'}
                readOnly={false}
              />
              {saleType === 'cash' && paidManuallyEdited && (
                <button
                  type="button"
                  onClick={() => {
                    setPaidManuallyEdited(false);
                    setPaidAmount(total > 0 ? String(total) : '');
                  }}
                  className="text-xs text-primary-600 dark:text-primary-400 mt-1 hover:underline"
                >
                  إعادة تعبئة بالمبلغ الكامل
                </button>
              )}
            </div>
            <div>
              <label className="label">ملاحظات</label>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="input" placeholder="اختياري" />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-3 border-t border-slate-100 dark:border-slate-700 text-sm">
            <div>
              <span className="text-slate-500 dark:text-slate-400">الإجمالي: </span>
              <span className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(subtotal)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">بعد الخصم: </span>
              <span className="font-bold text-slate-900 dark:text-slate-100">{formatMoney(total)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">المدفوع: </span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatMoney(paid)}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">المتبقي {saleType === 'client' ? '(على العميل)' : ''}: </span>
              <span className={`font-bold ${remaining > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {formatMoney(remaining)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={() => navigate(-1)} className="btn-secondary">إلغاء</button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? 'جاري الحفظ...' : (
              <>
                <Plus className="w-4 h-4" />
                حفظ فاتورة البيع
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default SaleInvoice;
