import React, { useMemo, useState } from 'react';
import { DailyLog } from '../types';
import { countShortfallReasons } from '../utils/shortfall';

const ShortfallStats: React.FC<{ logs: Record<string, DailyLog> }> = ({ logs }) => {
  const [range, setRange] = useState<7 | 30>(30);
  const rows = useMemo(() => countShortfallReasons(logs, range), [logs, range]);
  const max = rows[0]?.days || 1;
  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100" dir="rtl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-slate-800 header-font text-sm">أكثر أسباب التقصير</h3>
        <div className="flex gap-1">
          {([7, 30] as const).map(n => (
            <button key={n} type="button" onClick={() => setRange(n)}
              className={`px-3 py-1 rounded-full text-[10px] font-bold ${range === n ? 'bg-amber-500 text-white' : 'bg-slate-50 text-slate-500'}`}>
              {n === 7 ? 'آخر 7 أيام' : 'آخر 30 يوم'}
            </button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-[11px] text-slate-400 font-bold text-center">لا توجد أسباب مسجلة في هذه الفترة.</p>
      ) : (
        <>
          <p className="text-xs font-bold text-slate-700 mb-3">أكثر سبب: {rows[0].label} ({rows[0].days} {rows[0].days === 1 ? 'يوم' : 'أيام'})</p>
          <div className="space-y-2">
            {rows.map(r => (
              <div key={r.id}>
                <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1"><span>{r.label}</span><span>{r.days}</span></div>
                <div className="h-2 bg-slate-50 rounded-full overflow-hidden"><div className="h-full bg-amber-400" style={{ width: `${(r.days / max) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default ShortfallStats;
