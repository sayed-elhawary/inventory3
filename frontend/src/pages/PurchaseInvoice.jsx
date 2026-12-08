import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { ShoppingCart, Plus, Trash2, ScanBarcode, Search } from 'lucide-react';
import ProductGrid from '../components/ProductGrid';
import toast from 'react-hot-toast';

const PurchaseInvoice = () => {
  const navigate = useNavigate();
  const barcodeRef = useRef(null);

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [supplierId, setSupplierId] = useState('');
  const [items, setItems] = useState([]);
  const [paidAmount, setPaidAmount] = useState('');
  const [discount, setDiscount] = useState('');
  const [notes, setNotes] = useState('');
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseId, setWarehouseId] = useState('');

  useEffect(() => {
    api.get('/warehouses').then(({data}) => { setWarehouses(data.filter(w => w.isActive)); const d=data.find(w=>w.isDefault&&w.isActive); if(d)setWarehouseId(d._id); }).catch(() => {});
  }, []);

  useEffect(() => {
    Promise.all([api.get('/suppliers'), api.get('/products')])
      .then(([s, p]) => {
        setSuppliers(s.data);
        setProducts(p.data);
      })
      .catch(() => toast.error('فشل تحميل البيانات'));
  }, []);

  const getProductUnits = (product) =>
    Array.isArray(product.units) && product.units.length
      ? product.units
      : [{ name: product.packagingType || 'وحدة', factor: 1 }];

  const addProduct = (product, qty = 1, price = null) => {
    const units = getProductUnits(product);
    const baseUnit = units.find((u) => Number(u.factor) === 1) || units[0];
    const unitPrice = price ?? (Number(product.purchasePrice) || 0) / Number(baseUnit.factor || 1);
    setItems((prev) => {
      const exists = prev.find((i) => i.productId === product._id);
      if (exists) return prev.map((i) => i.productId === product._id
        ? { ...i, quantity: Number(i.quantity) + qty, total: (Number(i.quantity) + qty) * Number(i.unitPrice) }
        : i);
      return [...prev, {
        productId: product._id, name: product.name, serial: product.serialNumber,
        barcode: product.barcode || '', units, unitName: baseUnit.name,
        unitFactor: Number(baseUnit.factor || 1), quantity: qty, unitPrice,
        total: qty * unitPrice,
      }];
    });
  };

  const handleBarcode = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const code = barcode.trim();
      if (!code) return;
      const product = products.find(
        (p) => p.barcode === code || p.serialNumber === code
      );
      if (product) {
        addProduct(product);
        toast.success('تم إضافة: ' + product.name);
        setBarcode('');
      } else {
        toast.error('صنف غير موجود بهذا الباركود');
      }
    }
  };

  // كمية وسعر كنص عشان تقدر تكتب بحرية بدون أسهم أو validation المتصفح
  const updateItem = (index, field, value) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        if (field === 'unitName') {
          const selected = item.units.find((u) => u.name === value);
          if (!selected) return item;
          const product = products.find((p) => p._id === item.productId);
          const price = (Number(product?.purchasePrice) || 0) / Number(selected.factor);
          return { ...item, unitName: selected.name, unitFactor: Number(selected.factor),
            unitPrice: price, total: (Number(item.quantity) || 0) * price };
        }
        // نسمح بالقيمة الفاضية أثناء الكتابة
        if (value === '' || value === '-') {
          return { ...item, [field]: value, total: 0 };
        }
        const num = parseFloat(value);
        if (isNaN(num)) return item;
        const updated = { ...item, [field]: num };
        const qty = field === 'quantity' ? num : Number(updated.quantity) || 0;
        const price = field === 'unitPrice' ? num : Number(updated.unitPrice) || 0;
        updated.total = qty * price;
        return updated;
      })
    );
  };

  const removeItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const subtotal = items.reduce((s, i) => s + (Number(i.total) || 0), 0);
  const disc = Number(discount) || 0;
  const total = Math.max(0, subtotal - disc);
  const paid = Number(paidAmount) || 0;
  const remaining = Math.max(0, total - paid);

  const filteredProducts = products.filter(
    (p) =>
      !productSearch ||
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.barcode?.includes(productSearch) ||
      p.serialNumber?.toLowerCase().includes(productSearch.toLowerCase())
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error('اختر المورد');
      return;
    }
    if (!items.length) {
      toast.error('أضف صنفاً واحداً على الأقل');
      return;
    }

    // تحقق من الكميات والأسعار
    for (const item of items) {
      const qty = Number(item.quantity);
      const price = Number(item.unitPrice);
      if (!qty || qty <= 0) {
        toast.error('كمية غير صالحة للصنف: ' + item.name);
        return;
      }
      if (price < 0 || isNaN(price)) {
        toast.error('سعر غير صالح للصنف: ' + item.name);
        return;
      }
    }

    setLoading(true);
    try {
      const { data } = await api.post('/invoices/purchase', {
        supplierId,
        warehouseId: warehouseId || undefined,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          unitName: i.unitName,
          unitFactor: Number(i.unitFactor || 1),
          unitPrice: Number(i.unitPrice),
        })),
        paidAmount: paid,
        discount: disc,
        notes,
      });
      toast.success('تم حفظ فاتورة الشراء ' + data.serialNumber);
      navigate('/invoices');
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل حفظ الفاتورة');
    } finally {
      setLoading(false);
    }
  };

  const formatMoney = (n) =>
    new Intl.NumberFormat('ar-EG', {
      style: 'currency',
      currency: 'EGP',
      maximumFractionDigits: 2,
    }).format(n || 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ShoppingCart className="w-6 h-6 text-primary-600 dark:text-primary-400" />
          فاتورة شراء
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          اشترِ من مورد مسجل — الرصيد والمخزون يتحدثان تلقائياً
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {warehouses.length > 0 && <div className="card p-4"><label className="label">المخزن الذي ستتم عليه الحركة<select className="input mt-1" value={warehouseId} onChange={e=>setWarehouseId(e.target.value)}><option value="">المخزن الافتراضي</option>{warehouses.map(w=><option key={w._id} value={w._id}>{w.name}{w.isDefault?' (افتراضي)':''}</option>)}</select></label></div>}
        {/* Supplier */}
        <div className="card p-5">
          <label className="label">المورد *</label>
          <select
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="input"
            required
          >
            <option value="">— اختر المورد —</option>
            {suppliers.map((s) => (
              <option key={s._id} value={s._id}>
                {s.serialNumber} — {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Barcode + search */}
        <div className="card p-5 space-y-4">
          <div>
            <label className="label flex items-center justify-between">
              <span>مسح باركود الصنف</span>
              <button
                type="button"
                onClick={() => barcodeRef.current?.focus()}
                className="text-xs text-primary-600 dark:text-primary-400 font-medium flex items-center gap-1"
              >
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
                placeholder="امسح الباركود أو اكتبه واضغط Enter..."
              />
              <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            </div>
          </div>

          <div>
            <label className="label">أو ابحث واختر صنف</label>
            <div className="relative mb-2">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="input pr-10"
                placeholder="بحث بالاسم أو الباركود..."
              />
            </div>
            {productSearch && (
              <div className="border border-slate-200 dark:border-slate-700 rounded-lg max-h-40 overflow-y-auto">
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
                    <span className="font-medium">{p.name}</span>
                    <span className="text-xs text-slate-400">
                      {p.barcode || p.serialNumber}
                    </span>
                  </button>
                ))}
                {filteredProducts.length === 0 && (
                  <p className="px-3 py-2 text-sm text-slate-400">لا توجد نتائج</p>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-700">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">اختر من الأصناف (مع الصورة والرصيد)</p>
            <ProductGrid
              products={productSearch ? filteredProducts : products}
              onSelect={(p) => {
                addProduct(p);
                toast.success('تم إضافة: ' + p.name);
              }}
              showStock
            />
          </div>
        </div>

        {/* Items table */}
        <div className="card overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700 font-semibold text-slate-900 dark:text-slate-100">
            أصناف الفاتورة ({items.length})
          </div>
          {items.length === 0 ? (
            <div className="p-10 text-center text-slate-400 text-sm">
              امسح باركود أو ابحث عن صنف لإضافته
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="text-right font-medium px-4 py-2.5">الصنف</th>
                    <th className="text-right font-medium px-4 py-2.5 w-28">الكمية</th>
                    <th className="text-right font-medium px-4 py-2.5 w-32">سعر الشراء</th>
                    <th className="text-right font-medium px-4 py-2.5 w-28">الإجمالي</th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {items.map((item, idx) => (
                    <tr key={item.productId}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.name}</p>
                        <p className="text-xs text-slate-400 font-mono">
                          {item.barcode || item.serial}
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
                            // اسمح بأرقام ونقطة فقط
                            if (v === '' || /^\d*\.?\d*$/.test(v)) {
                              updateItem(idx, 'quantity', v);
                            }
                          }}
                          className="input py-1.5 text-center no-spinner"
                          placeholder="0"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.unitPrice}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === '' || /^\d*\.?\d*$/.test(v)) {
                              updateItem(idx, 'unitPrice', v);
                            }
                          }}
                          className="input py-1.5 text-center no-spinner"
                          placeholder="0"
                        />
                      </td>
                      <td className="px-4 py-2.5 font-semibold">
                        {formatMoney(item.total)}
                      </td>
                      <td className="px-2 py-2.5">
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                        >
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

        {/* Totals & payment */}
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
              <label className="label">المدفوع الآن</label>
              <input
                type="text"
                inputMode="decimal"
                value={paidAmount}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '' || /^\d*\.?\d*$/.test(v)) setPaidAmount(v);
                }}
                className="input no-spinner"
                placeholder="0"
              />
            </div>
            <div>
              <label className="label">ملاحظات</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input"
                placeholder="اختياري"
              />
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
              <span className="text-slate-500 dark:text-slate-400">المتبقي (علينا): </span>
              <span className="font-bold text-amber-600 dark:text-amber-400">{formatMoney(remaining)}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button type="button" onClick={() => navigate(-1)} className="btn-secondary">
            إلغاء
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? (
              'جاري الحفظ...'
            ) : (
              <>
                <Plus className="w-4 h-4" />
                حفظ فاتورة الشراء
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default PurchaseInvoice;
