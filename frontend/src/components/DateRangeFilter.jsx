import { todayStr } from '../utils/date';

const DateRangeFilter = ({ from, to, onFrom, onTo, onApply }) => {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <label className="label">من تاريخ</label>
        <input type="date" value={from} onChange={(e) => onFrom(e.target.value)} className="input" />
      </div>
      <div>
        <label className="label">إلى تاريخ</label>
        <input type="date" value={to} onChange={(e) => onTo(e.target.value)} className="input" />
      </div>
      {onApply && (
        <button type="button" onClick={onApply} className="btn-primary">عرض</button>
      )}
      <button
        type="button"
        onClick={() => {
          const t = todayStr();
          onFrom(t);
          onTo(t);
          onApply?.();
        }}
        className="btn-secondary text-sm"
      >
        اليوم
      </button>
    </div>
  );
};

export default DateRangeFilter;
