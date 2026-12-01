import React, { useState } from 'react';
import { HelpCircle, ChevronDown } from 'lucide-react';
import { DailyLog } from '../types';
import { SHORTFALL_REASONS, SHORTFALL_WORSHIPS } from '../utils/shortfall';

interface Props {
  log: DailyLog;
  score: number;
  target: number;
  onUpdateLog: (log: DailyLog) => void;
}

const ShortfallReasons: React.FC<Props> = ({ log, score, target, onUpdateLog }) => {
  const [showPer, setShowPer] = useState(false);
  const sf = log.shortfall || { reasons: [] };
  const isShort = score < target;

  const save = (next: NonNullable<DailyLog['shortfall']>) => {
    const empty = next.reasons.length === 0 && !next.note?.trim() && Object.keys(next.perWorship || {}).length === 0;
    onUpdateLog({ ...log, shortfall: empty ? undefined : next });
  };
  const toggle = (id: string) => {
    const has = sf.reasons.includes(id);
    save({ ...sf, reasons: has ? sf.reasons.filter(r => r !== id) : [...sf.reasons, id] });
  };
  const setPer = (wid: string, rid: string) => {
    const per = { ...(sf.perWorship || {}) };
    if (rid) per[wid] = rid; else delete per[wid];
    save({ ...sf, perWorship: per });
  };

  return (
    <div className="bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100" dir="rtl">
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2 bg-amber-50 rounded-xl"><HelpCircle className="w-5 h-5 text-amber-600" /></div>
        <div>
          <h3 className="font-bold text-slate-800 header-font text-sm">ليه التقصير النهاردة؟</h3>
          <p className="text-[10px] text-slate-400 font-bold">
            {isShort ? 'سكورك أقل من الهدف. اختر الأسباب لتعرف نفسك أكثر.' : 'اختياري. سجّل أي سبب فاتك به عمل اليوم.'} لا يؤثر على السكور.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mb-3">
        {SHORTFALL_REASONS.map(r => {
          const on = sf.reasons.includes(r.id);
          return (
            <button key={r.id} type="button" onClick={() => toggle(r.id)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all ${on ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-600 border-slate-100'}`}>
              {r.emoji} {r.label}
            </button>
          );
        })}
      </div>
      <textarea
        value={sf.note || ''}
        onChange={(e) => save({ ...sf, note: e.target.value })}
        placeholder="ملاحظة (اختياري)"
        rows={2}
        className="w-full p-3 rounded-xl border border-slate-100 bg-slate-50 text-xs font-bold outline-none resize-none"
      />
      <button type="button" onClick={() => setShowPer(!showPer)} className="mt-3 flex items-center gap-1 text-[11px] font-bold text-slate-500">
        سبب لكل عبادة فاتتني <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPer ? 'rotate-180' : ''}`} />
      </button>
      {showPer && (
        <div className="mt-2 space-y-2">
          {SHORTFALL_WORSHIPS.map(w => (
            <div key={w.id} className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-700">{w.label}</span>
              <select value={sf.perWorship?.[w.id] || ''} onChange={(e) => setPer(w.id, e.target.value)}
                className="p-2 rounded-lg border border-slate-100 bg-slate-50 text-[11px] font-bold">
                <option value="">لا يوجد</option>
                {SHORTFALL_REASONS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ShortfallReasons;
