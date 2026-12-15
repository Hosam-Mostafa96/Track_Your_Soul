import { useEffect, useRef } from 'react';
import { AppWeights, DailyLog, PrayerName } from './../types';
import { calculateTotalScore } from './../utils/scoring';
import { getIslamicDateString } from './../utils/prayerTimes';

// ===== التسجيل السريع من الشاشة الرئيسية =====
// التطبيق يسحب أي تسجيل اتعمل من برا (ويدجت / HTTP Shortcuts) ويطبّقه على سجل اليوم،
// ويرفع درجة اليوم للسيرفر عشان زر «درجتي» يعرضها.

export const QUICKLOG_TOKEN_KEY = 'awrad_quicklog_token';
const APPLIED_KEY = 'awrad_quicklog_applied';
const APPLIED_LIMIT = 300;

const PRAYERS: Record<string, PrayerName> = {
  fajr: PrayerName.FAJR,
  dhuhr: PrayerName.DHUHR,
  asr: PrayerName.ASR,
  maghrib: PrayerName.MAGHRIB,
  isha: PrayerName.ISHA,
};

export const QUICKLOG_LABELS: Record<string, string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
  athkar_morning: 'أذكار الصباح',
  athkar_evening: 'أذكار المساء',
};

export interface QuickLogEntry {
  id: string;
  ts: number;
  kind: string;
}

export function readQuickLogToken(): string {
  try {
    return localStorage.getItem(QUICKLOG_TOKEN_KEY) || '';
  } catch (_) {
    return '';
  }
}

// يطبّق تسجيلًا واحدًا على سجل اليوم (فرض أو أذكار)، ويترك الباقي كما هو
export function applyQuickLogEntry(log: DailyLog, kind: string, createEmptyLog: (date: string) => DailyLog): DailyLog {
  const prayerName = PRAYERS[kind];
  if (prayerName) {
    const empty = createEmptyLog(log.date);
    const currentPrayers = log.prayers || empty.prayers;
    const entry = currentPrayers[prayerName] || empty.prayers[prayerName];
    return {
      ...log,
      prayers: { ...currentPrayers, [prayerName]: { ...entry, performed: true } },
    };
  }

  if (kind === 'athkar_morning' || kind === 'athkar_evening') {
    const empty = createEmptyLog(log.date);
    const athkar = log.athkar || empty.athkar;
    const checklists = athkar.checklists || empty.athkar.checklists;
    return {
      ...log,
      athkar: {
        ...athkar,
        checklists: { ...checklists, [kind === 'athkar_morning' ? 'morning' : 'evening']: true },
      },
    };
  }

  return log;
}

interface UseQuickLogArgs {
  logs: Record<string, DailyLog>;
  updateLog: (updated: DailyLog, activityLabel?: string, activityType?: string) => void;
  createEmptyLog: (date: string) => DailyLog;
  weights: AppWeights;
  targetScore: number;
  ready: boolean;
}

export function useQuickLog({ logs, updateLog, createEmptyLog, weights, targetScore, ready }: UseQuickLogArgs): void {
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const pullInFlight = useRef(false);
  const pushTimer = useRef<number | null>(null);

  const pull = async () => {
    const token = readQuickLogToken();
    if (!token || pullInFlight.current || !navigator.onLine) return;
    pullInFlight.current = true;
    try {
      const res = await fetch(`/api/quick-log?action=pending&token=${encodeURIComponent(token)}`);
      if (!res.ok) return;
      const data = await res.json();
      const entries: QuickLogEntry[] = Array.isArray(data && data.entries) ? data.entries : [];

      let applied: string[] = [];
      try {
        const raw = localStorage.getItem(APPLIED_KEY);
        applied = raw ? JSON.parse(raw) : [];
      } catch (_) {
        applied = [];
      }
      const seen = new Set(applied);
      const fresh = entries.filter((e) => e && e.id && e.kind && !seen.has(e.id));
      if (!fresh.length) return;

      const byDate = new Map<string, string[]>();
      fresh.forEach((entry) => {
        const date = getIslamicDateString(new Date(entry.ts));
        const kinds = byDate.get(date) || [];
        kinds.push(entry.kind);
        byDate.set(date, kinds);
      });

      byDate.forEach((kinds, date) => {
        let next = logsRef.current[date] || createEmptyLog(date);
        kinds.forEach((kind) => {
          next = applyQuickLogEntry(next, kind, createEmptyLog);
        });
        const label = QUICKLOG_LABELS[kinds[0]] || 'عبادة';
        updateLog(next, `تسجيل سريع: ${label}`);
      });

      localStorage.setItem(APPLIED_KEY, JSON.stringify([...applied, ...fresh.map((e) => e.id)].slice(-APPLIED_LIMIT)));
    } catch (_) {
      // الشبكة قطعت أو السيرفر مش متاح: نحاول تاني في المرة الجاية
    } finally {
      pullInFlight.current = false;
    }
  };

  // سحب أول ما التطبيق يفتح
  useEffect(() => {
    if (ready) pull();
  }, [ready]);

  // وسحب كمان لما يرجع للتطبيق من الخلفية
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') pull();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // رفع درجة اليوم للسيرفر (بعد أي تغيير، بتأخير بسيط) عشان زر «درجتي»
  useEffect(() => {
    if (!ready) return;
    const token = readQuickLogToken();
    if (!token) return;
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => {
      const date = getIslamicDateString();
      const log = logsRef.current[date] || createEmptyLog(date);
      const score = calculateTotalScore(log, weights);
      fetch('/api/quick-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'state', token, state: { date, score, target: targetScore } }),
      }).catch(() => {});
    }, 4000);
    return () => {
      if (pushTimer.current) window.clearTimeout(pushTimer.current);
    };
  }, [logs, ready, weights, targetScore]);
}

export default useQuickLog;
