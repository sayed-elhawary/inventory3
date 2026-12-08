import { useEffect, useState } from 'react';
import api from '../api/axios';
import { Boxes, Search, Package } from 'lucide-react';
import { formatMoney, imgUrl } from '../utils/date';
import toast from 'react-hot-toast';

const Inventory = () => {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/stock/inventory')
      .then((r) => setProducts(r.data))
      .catch(() => toast.error('فشل تحميل المخزون'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = products.filter(
    (p) =>
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.barcode?.includes(search) ||
      p.serialNumber?.toLowerCase().includes(search.toLowerCase())
  );

  const totalValue = filtered.reduce(
    (s, p) => s + (p.currentBalance || 0) * (p.purchasePrice || 0),
    0
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Boxes className="w-6 h-6 text-primary-600 dark:text-primary-400" />
            المخزون
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {filtered.length} صنف · قيمة المخزون: {formatMoney(totalValue)}
          </p>
        </div>
        <div className="relative max-w-xs w-full">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input className="input pr-10" placeholder="بحث..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-primary-200 dark:border-primary-800 border-t-primary-600 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {filtered.map((p) => (
            <div key={p._id} className="card overflow-hidden">
              <div className="aspect-square bg-slate-100 dark:bg-slate-700">
                {p.images?.[0] ? (
                  <img src={imgUrl(p.images[0])} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                  </div>
                )}
              </div>
              <div className="p-3">
                <p className="font-medium text-sm text-slate-900 dark:text-slate-100 line-clamp-2">{p.name}</p>
                <p className="text-xs text-slate-400 font-mono mt-0.5">{p.serialNumber}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className={`text-sm font-bold ${(p.currentBalance || 0) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                    {p.currentBalance ?? 0} {p.packagingType || ''}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{p.packagingType}</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  قيمة: {formatMoney((p.currentBalance || 0) * (p.purchasePrice || 0))}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Inventory;
