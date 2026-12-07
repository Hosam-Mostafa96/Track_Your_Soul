/**
 * محرّك بطاقة «عبادة هذه الساعة»: يحدد نطاق الوقت من مواقيت الصلاة،
 * ويختار العبادة المناسبة، ويدوّر بين عبادات النطاق مع كل فتح للتطبيق.
 */
import { format, subDays } from 'date-fns';
import { getPrayerTimesForDate, getUserLocationAndMethod } from './prayerTimes';
import { WINDOW_ACTS, WINDOW_LABELS, TimeWindowId, WorshipAct } from '../data/timeWorship';

export interface TimeWindow {
  id: TimeWindowId;
  label: string;
  hint: string;
  startCycle: number;
  endCycle: number;
  endClock: string;
}

export interface CardState {
  key: string;
  currentId: string;
  seen: string[];
  dismissed: boolean;
}

export const TIME_CARD_STORAGE_KEY = 'worship_time_card_v1';
const HOURS_IN_DAY = 24;

const cycleOf = (hour: number, maghrib: number) => (hour - maghrib + HOURS_IN_DAY) % HOURS_IN_DAY;

export function formatHourLabel(hour: number): string {
  const normalized = ((hour % HOURS_IN_DAY) + HOURS_IN_DAY) % HOURS_IN_DAY;
  let hours = Math.floor(normalized);
  const rawMinutes = Math.round((normalized - hours) * 60);
  let minutes = rawMinutes;
  if (minutes === 60) {
    minutes = 0;
    hours += 1;
  }
  const period = hours % HOURS_IN_DAY >= 12 ? 'م' : 'ص';
  const display = hours % 12 === 0 ? 12 : hours % 12;
  return `${display}:${minutes < 10 ? `0${minutes}` : minutes} ${period}`;
}

export function getPrayerRawTimes(now: Date = new Date()): Record<string, number> {
  const { lat, lng, tzOffset, isEgyptianMethod } = getUserLocationAndMethod();
  return getPrayerTimesForDate(now, lat, lng, tzOffset, isEgyptianMethod).rawTimes;
}

/**
 * نطاقات اليوم الشرعي كاملة، محسوبة في «مساحة الليل» التي تبدأ بأذان المغرب،
 * حتى لا تتشعب المقارنة عند منتصف الليل.
 */
export function buildWindows(raw: Record<string, number>): TimeWindow[] {
  const { fajr, sunrise, dhuhr, asr, maghrib, isha } = raw;
  const at = (hour: number) => cycleOf(hour, maghrib);

  const ishaAt = at(isha);
  const fajrAt = at(fajr);
  const nightLength = Math.max(0.5, fajrAt - ishaAt);
  const third = nightLength / 3;
  const saharAt = ishaAt + (nightLength * 5) / 6;

  const sunriseAt = at(sunrise);
  const duhaStart = sunriseAt + 0.33;
  const dhuhrAt = at(dhuhr) - 0.25;
  const asrAt = at(asr);

  const list: Array<{ id: TimeWindowId; start: number; end: number }> = [
    { id: 'maghrib', start: 0, end: ishaAt },
    { id: 'isha', start: ishaAt, end: ishaAt + third },
    { id: 'midnight', start: ishaAt + third, end: ishaAt + 2 * third },
    { id: 'last_third', start: ishaAt + 2 * third, end: saharAt },
    { id: 'sahar', start: saharAt, end: fajrAt },
    { id: 'fajr', start: fajrAt, end: duhaStart },
    { id: 'duha', start: duhaStart, end: dhuhrAt },
    { id: 'dhuhr', start: dhuhrAt, end: asrAt },
    { id: 'asr', start: asrAt, end: HOURS_IN_DAY },
  ];

  return list.map((item) => ({
    id: item.id,
    label: WINDOW_LABELS[item.id].label,
    hint: WINDOW_LABELS[item.id].hint,
    startCycle: item.start,
    endCycle: item.end,
    endClock: formatHourLabel(item.end + maghrib),
  }));
}

export function getCurrentWindow(now: Date = new Date(), raw?: Record<string, number>): TimeWindow {
  const times = raw || getPrayerRawTimes(now);
  const windows = buildWindows(times);
  const nowHour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  const position = cycleOf(nowHour, times.maghrib);
  return windows.find((w) => position >= w.startCycle && position < w.endCycle) || windows[windows.length - 1];
}

/** مفتاح النطاق: تاريخ الليلة التي ينتمي إليها الوقت (ما قبل الفجر يتبع ليلة أمس). */
export function getWindowKey(now: Date, raw: Record<string, number>, window: TimeWindow): string {
  const nowHour = now.getHours() + now.getMinutes() / 60;
  const belongsToPreviousDay = nowHour < raw.fajr;
  const dateKey = format(belongsToPreviousDay ? subDays(now, 1) : now, 'yyyy-MM-dd');
  return `${dateKey}|${window.id}`;
}

export function loadCardState(): CardState | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(TIME_CARD_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CardState;
    if (!parsed || typeof parsed.key !== 'string' || typeof parsed.currentId !== 'string') return null;
    return {
      key: parsed.key,
      currentId: parsed.currentId,
      seen: Array.isArray(parsed.seen) ? parsed.seen.filter((id) => typeof id === 'string') : [],
      dismissed: Boolean(parsed.dismissed),
    };
  } catch (_) {
    return null;
  }
}

export function saveCardState(state: CardState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(TIME_CARD_STORAGE_KEY, JSON.stringify(state));
  } catch (_) {
    // تخزين ممتلئ أو محجوب: البطاقة تعمل بلا حفظ
  }
}

/**
 * يختار العبادة التالية في النطاق: يتقدم خطوة مع كل فتح،
 * ولا يعيد العبادة نفسها مرتين متتاليتين ما دام في النطاق عبادة لم تُعرض بعد.
 */
export function pickAct(
  windowId: TimeWindowId,
  key: string,
  previous: CardState | null
): { act: WorshipAct; state: CardState } {
  const acts = WINDOW_ACTS[windowId];
  if (!acts || acts.length === 0) {
    throw new Error(`لا توجد عبادات للنطاق: ${windowId}`);
  }

  if (!previous || previous.key !== key) {
    const first = acts[0];
    return { act: first, state: { key, currentId: first.id, seen: [first.id], dismissed: false } };
  }

  const currentIndex = acts.findIndex((act) => act.id === previous.currentId);
  const seen = previous.seen.filter((id) => acts.some((act) => act.id === id));

  let nextIndex = acts.findIndex((act, index) => index > currentIndex && !seen.includes(act.id));
  if (nextIndex === -1) {
    nextIndex = acts.findIndex((act) => !seen.includes(act.id));
  }
  if (nextIndex === -1) {
    nextIndex = (currentIndex + 1) % acts.length;
  }

  const act = acts[nextIndex];
  return {
    act,
    state: {
      key,
      currentId: act.id,
      seen: seen.includes(act.id) ? seen : [...seen, act.id],
      dismissed: false,
    },
  };
}
