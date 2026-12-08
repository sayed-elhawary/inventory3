import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import ProductGrid from '../components/ProductGrid';
import { RotateCcw, Trash2, ScanBarcode } from 'lucide-react';
import { formatMoney } from '../utils/date';
import toast from 'react-hot-toast';

const PurchaseReturn = () => {
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [supplierId, setSupplierId] = useState('');
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [items, setItems] = useState([]);
  const [refundAmount, setRefundAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [barcode, setBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const barcodeRef = useRef(null);

  useEffect(() => {
    api.get('/warehouses').then(({data})=>{setWarehouses(data.filter(w=>w.isActive));const d=data.find(w=>w.isDefault&&w.isActive);if(d)setWarehouseId(d._id)}).catch(()=>{});
    Promise.all([api.get('/suppliers'), api.get('/products')]).then(([s, p]) => {
      setSuppliers(s.data);
      setProducts(p.data.filter((x) => (x.currentBalance || 0) > 0));
    });
  }, []);

  const addProduct = (product) => {
    setItems((prev) => {
      const ex = prev.find((i) => i.productId === product._id);
      if (ex) {
        if (ex.quantity + 1 > product.currentBalance) {
          toast.error('الرصيد المتاح: ' + product.currentBalance);
          return prev;
        }
        return prev.map((i) =>
          i.productId === product._id
            ? { ...i, quantity: i.quantity + 1, total: (i.quantity + 1) * i.unitPrice }
            : i
        );
      }
      return [...prev, {
        productId: product._id, name: product.name, stock: product.currentBalance,
        quantity: 1, unitPrice: product.purchasePrice || 0,
        total: product.purchasePrice || 0,
      }];
    });
  };

  const handleBarcode = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const p = products.find((x) => x.barcode === barcode.trim() || x.serialNumber === barcode.trim());
    if (p) { addProduct(p); toast.success('تم إضافة: ' + p.name); setBarcode(''); }
    else toast.error('صنف غير موجود أو بدون رصيد');
  };

  const updateItem = (idx, field, value) => {
    setItems((prev) => prev.map((item, i) => {
      if (i !== idx) return item;
      if (value === '' || /^\d*\.?\d*$/.test(value)) {
        const num = value === '' ? '' : parseFloat(value);
        const updated = { ...item, [field]: value === '' ? '' : num };
        if (field === 'quantity' && typeof num === 'number' && num > item.stock) {
          toast.error('المتاح: ' + item.stock);
          updated.quantity = item.stock;
        }
        const q = Number(updated.quantity) || 0;
        const pr = Number(updated.unitPrice) || 0;
        updated.total = q * pr;
        return updated;
      }
      return item;
    }));
  };

  const total = items.reduce((s, i) => s + (Number(i.total) || 0), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supplierId) return toast.error('اختر المورد');
    if (!items.length) return toast.error('أضف أصنافاً');
    setLoading(true);
    try {
      await api.post('/invoices/purchase-return', {
        supplierId,
        warehouseId: warehouseId || undefined,
        items: items.map((i) => ({ productId: i.productId, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })),
        refundAmount: Number(refundAmount) || 0,
        notes,
      });
      toast.success('تم حفظ مرتجع الشراء');
      navigate('/invoices');
    } catch (err) {
      toast.error(err.response?.data?.message || 'فشل الحفظ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-6">
        <RotateCcw className="w-6 h-6 text-primary-600 dark:text-primary-400" /> مرتجع شراء
      </h1>
      <form onSubmit={handleSubmit} className="space-y-5">
        {warehouses.length>0&&<div className="card p-4"><label className="label">المخزن الذي سيتم صرف المرتجع منه<select className="input mt-1" value={warehouseId} onChange={e=>setWarehouseId(e.target.value)}>{warehouses.map(w=><option key={w._id} value={w._id}>{w.name}</option>)}</select></label></div>}
        <div className="card p-5">
          <label className="label">المورد *</label>
          <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
            <option value="">— اختر —</option>
            {suppliers.map((s) => <option key={s._id} value={s._id}>{s.serialNumber} — {s.name}</option>)}
          </select>
        </div>
        <div className="card p-5">
          <label className="label">باركود</label>
          <input ref={barcodeRef} className="input font-mono mb-4" value={barcode} onChange={(e) => setBarcode(e.target.value)} onKeyDown={handleBarcode} placeholder="امسح واضغط Enter" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3">اختر من الأصناف (المتاح فقط) — يظهر الرصيد</p>
          <ProductGrid products={products} onSelect={addProduct} showStock />
        </div>
        {items.length > 0 && (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                <th className="text-right px-4 py-2">الصنف</th>
                <th className="text-right px-4 py-2 w-24">كمية</th>
                <th className="text-right px-4 py-2 w-28">سعر</th>
                <th className="text-right px-4 py-2">إجمالي</th>
                <th className="w-10"></th>
              </tr></thead>
              <tbody className="divide-y">
                {items.map((item, idx) => (
                  <tr key={item.productId}>
                    <td className="px-4 py-2">{item.name} <span className="text-xs text-slate-400">(متاح {item.stock})</span></td>
                    <td className="px-4 py-2"><input className="input py-1 text-center no-spinner" value={item.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} /></td>
                    <td className="px-4 py-2"><input className="input py-1 text-center no-spinner" value={item.unitPrice} onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)} /></td>
                    <td className="px-4 py-2 font-semibold">{formatMoney(item.total)}</td>
                    <td><button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="p-1 text-red-500"><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="card p-5 flex flex-wrap gap-4 items-end">
          <div><label className="label">مبلغ مسترد نقداً</label><input className="input no-spinner" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder="0" /></div>
          <div className="flex-1"><label className="label">ملاحظات</label><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <div className="text-sm font-bold">الإجمالي: {formatMoney(total)}</div>
        </div>
        <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? '...' : 'حفظ مرتجع الشراء'}</button>
      </form>
    </div>
  );
};
export default PurchaseReturn;
