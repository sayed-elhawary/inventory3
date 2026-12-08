import { imgUrl, formatMoney } from '../utils/date';
import { Package, Plus } from 'lucide-react';

const ProductGrid = ({ products, onSelect, showStock = true, emptyText = 'لا توجد أصناف' }) => {
  if (!products?.length) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        <Package className="w-10 h-10 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
        {emptyText}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
      {products.map((p) => (
        <button
          key={p._id}
          type="button"
          onClick={() => onSelect(p)}
          className="card overflow-hidden text-right hover:ring-2 hover:ring-primary-400 transition-all group"
        >
          <div className="aspect-square bg-slate-100 dark:bg-slate-700 relative">
            {p.images?.[0] ? (
              <img src={imgUrl(p.images[0])} alt={p.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Package className="w-10 h-10 text-slate-300 dark:text-slate-600" />
              </div>
            )}
            <div className="absolute inset-0 bg-primary-600/0 group-hover:bg-primary-600/10 flex items-center justify-center transition-colors">
              <Plus className="w-8 h-8 text-white opacity-0 group-hover:opacity-100 drop-shadow" />
            </div>
          </div>
          <div className="p-2.5">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">{p.name}</p>
            <p className="text-xs text-slate-400 font-mono mt-0.5">{p.barcode || p.serialNumber}</p>
            {showStock && (
              <p className={`text-xs mt-1 font-semibold ${(p.currentBalance || 0) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                الرصيد: {p.currentBalance ?? 0} {p.packagingType || ''}
              </p>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              شراء: {formatMoney(p.purchasePrice)} · بيع: {formatMoney(p.sellingPrice)}
            </p>
          </div>
        </button>
      ))}
    </div>
  );
};

export default ProductGrid;
