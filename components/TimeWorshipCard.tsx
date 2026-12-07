import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Moon, Sparkles, X } from 'lucide-react';
import { DailyLog } from '../types';
import { WINDOW_ACTS, WorshipAct } from '../data/timeWorship';
import {
  CardState,
  TimeWindow,
  getCurrentWindow,
  getPrayerRawTimes,
  getWindowKey,
  loadCardState,
  pickAct,
  saveCardState,
} from '../utils/timeWorshipEngine';

interface TimeWorshipCardProps {
  log: DailyLog;
  onUpdateLog: (log: DailyLog) => void;
  onSwitchTab?: (tab: string) => void;
}

interface ResolvedCard {
  window: TimeWindow;
  act: WorshipAct;
  state: CardState;
}

/** حارس على مستوى الوحدة: فتح التطبيق مرة واحدة يقدّم العبادة خطوة واحدة فقط. */
let advancedThisLoad = false;

const TAB_LABELS: Record<string, string> = {
  athkar: 'الأذكار',
  quran: 'القرآن',
  entry: 'التسجيل',
};

function resolveCard(advance: boolean): ResolvedCard {
  const now = new Date();
  const raw = getPrayerRawTimes(now);
  const window = getCurrentWindow(now, raw);
  const key = getWindowKey(now, raw, window);
  const previous = loadCardState();

  if (!advance && previous && previous.key === key) {
    const acts = WINDOW_ACTS[window.id];
    const current = acts.find((act) => act.id === previous.currentId) || acts[0];
    return { window, act: current, state: previous };
  }

  const { act, state } = pickAct(window.id, key, previous);
  saveCardState(state);
  return { window, act, state };
}

export const TimeWorshipCard: React.FC<TimeWorshipCardProps> = ({ log, onUpdateLog, onSwitchTab }) => {
  const [card, setCard] = useState<ResolvedCard | null>(null);
  const cardRef = useRef<ResolvedCard | null>(null);

  const applyCard = useCallback((next: ResolvedCard) => {
    cardRef.current = next;
    setCard(next);
  }, []);

  useEffect(() => {
    const shouldAdvance = !advancedThisLoad;
    advancedThisLoad = true;
    applyCard(resolveCard(shouldAdvance));
  }, [applyCard]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = cardRef.current;
      if (!current) return;
      const now = new Date();
      const raw = getPrayerRawTimes(now);
      const nextWindow = getCurrentWindow(now, raw);
      const nextKey = getWindowKey(now, raw, nextWindow);
      if (nextKey === current.state.key) return;
      const previous = loadCardState();
      const { act, state } = pickAct(nextWindow.id, nextKey, previous);
      saveCardState(state);
      applyCard({ window: nextWindow, act, state });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [applyCard]);

  const dismiss = useCallback(() => {
    const current = cardRef.current;
    if (!current) return;
    const state: CardState = { ...current.state, dismissed: true };
    saveCardState(state);
    applyCard({ ...current, state });
  }, [applyCard]);

  const markDone = useCallback(() => {
    const current = cardRef.current;
    if (!current) return;
    const done = log.timeWorshipActs || [];
    if (done.includes(current.act.id)) return;
    onUpdateLog({ ...log, timeWorshipActs: [...done, current.act.id] });
  }, [log, onUpdateLog]);

  if (!card || card.state.dismissed) return null;

  const acts = WINDOW_ACTS[card.window.id];
  const position = Math.max(0, acts.findIndex((act) => act.id === card.act.id));
  const isDone = (log.timeWorshipActs || []).includes(card.act.id);

  return (
    <div
      data-time-worship-card="1"
      className="bg-gradient-to-br from-emerald-950 via-teal-950 to-slate-950 text-white rounded-[2rem] p-5 shadow-md border border-emerald-500/20 relative overflow-hidden animate-in fade-in duration-500"
    >
      <div className="absolute -top-16 -left-12 w-44 h-44 bg-emerald-500/20 rounded-full blur-[60px] pointer-events-none" />
      <div className="absolute top-0 right-8 left-8 h-[3px] bg-gradient-to-l from-transparent via-amber-400 to-transparent rounded-full opacity-80" />

      <div className="relative flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-black px-2.5 py-1 rounded-full header-font">
          <Moon className="w-3 h-3" />
          {card.window.label}
        </span>
        <button
          type="button"
          onClick={dismiss}
          aria-label="إغلاق البطاقة حتى هذا الوقت"
          title="إغلاق حتى هذا الوقت"
          className="p-1.5 rounded-full bg-white/10 border border-white/15 text-emerald-100 hover:bg-white/20 active:scale-95 transition-all"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="relative flex items-center gap-2.5 mt-3">
        <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[9px] font-black text-emerald-300 tracking-wide header-font">
            عبادة هذه الساعة · {position + 1} من {acts.length}
          </p>
          <h3 className="text-sm font-black header-font leading-tight mt-0.5">{card.act.title}</h3>
          <p className="text-[10px] text-emerald-200/80 font-bold header-font mt-0.5">{card.act.sub}</p>
        </div>
      </div>

      <p className="relative text-[11px] leading-relaxed text-emerald-50/85 font-bold header-font mt-2.5">
        {card.act.body}
      </p>

      {card.act.quote ? (
        <div className="relative mt-3 bg-white/5 border border-white/10 rounded-2xl px-3 py-3 text-center quran-font text-[15px] leading-loose text-amber-100">
          {card.act.quote}
        </div>
      ) : null}

      <p className="relative mt-2.5 text-[9.5px] text-emerald-300/90 font-bold header-font">المصدر: {card.act.source}</p>
      <p className="relative text-[9px] text-emerald-300/70 font-bold header-font">الحكم: {card.act.grade}</p>

      <div className="relative flex gap-2 mt-3">
        <button
          type="button"
          onClick={markDone}
          disabled={isDone}
          className={`flex-1 rounded-2xl py-2.5 px-2 font-black text-xs header-font flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
            isDone
              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
              : 'bg-gradient-to-br from-amber-400 to-amber-500 text-emerald-950 shadow-md'
          }`}
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
          تم بحمد الله
        </button>
        {card.act.tab && onSwitchTab ? (
          <button
            type="button"
            onClick={() => onSwitchTab(card.act.tab as string)}
            className="shrink-0 rounded-2xl px-3 py-2.5 bg-white/5 border border-white/15 text-emerald-100 font-black text-[10px] header-font flex items-center gap-1 active:scale-95 transition-all"
          >
            {TAB_LABELS[card.act.tab] || 'افتح'}
            <ChevronLeft className="w-3 h-3" />
          </button>
        ) : null}
      </div>

      <div className="relative flex items-center justify-between mt-2.5 pt-2 border-t border-white/10 text-[9px] text-emerald-200/70 font-bold header-font">
        <span>وقتها حتى {card.window.endClock}</span>
        <span className="flex items-center gap-1">
          {acts.map((act) => (
            <span
              key={act.id}
              className={`w-1.5 h-1.5 rounded-full ${act.id === card.act.id ? 'bg-amber-400' : 'bg-white/25'}`}
            />
          ))}
        </span>
      </div>
    </div>
  );
};
