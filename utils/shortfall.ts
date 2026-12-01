import { DailyLog } from '../types';

export interface ShortfallReason { id: string; label: string; emoji: string }

export const SHORTFALL_REASONS: ShortfallReason[] = [
  { id: 'sick', label: 'تعب أو مرض', emoji: '🤒' },
  { id: 'sleep', label: 'نوم قليل أو متأخر', emoji: '😴' },
  { id: 'travel_work', label: 'سفر أو شغل', emoji: '🧳' },
  { id: 'study', label: 'انشغال بالدراسة', emoji: '📚' },
  { id: 'low_energy', label: 'ضيق وانخفاض همة', emoji: '😔' },
  { id: 'ghafla', label: 'غفلة', emoji: '🌫️' },
  { id: 'forgot', label: 'نسيان', emoji: '💭' },
  { id: 'no_time', label: 'ضيق وقت', emoji: '⏳' },
  { id: 'family', label: 'ظروف أسرية', emoji: '🏠' },
  { id: 'phone', label: 'تشتيت الجوال', emoji: '📱' },
  { id: 'other', label: 'أخرى', emoji: '✍️' },
];

export const SHORTFALL_WORSHIPS: { id: string; label: string }[] = [
  { id: 'fajr', label: 'الفجر' },
  { id: 'dhuhr', label: 'الظهر' },
  { id: 'asr', label: 'العصر' },
  { id: 'maghrib', label: 'المغرب' },
  { id: 'isha', label: 'العشاء' },
  { id: 'athkar', label: 'الأذكار' },
  { id: 'quran', label: 'ورد القرآن' },
  { id: 'nawafil', label: 'النوافل' },
  { id: 'knowledge', label: 'العلم والقراءة' },
];

export const reasonLabel = (id: string): string =>
  SHORTFALL_REASONS.find(r => r.id === id)?.label || id;

export interface ShortfallCount { id: string; label: string; days: number }

/** عدد الأيام لكل سبب خلال آخر n يوما (يوم يحمل السبب مرة واحدة حتى لو تكرر في أكثر من عبادة). */
export const countShortfallReasons = (logs: Record<string, DailyLog>, days: number, today: Date = new Date()): ShortfallCount[] => {
  const since = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1);
  const counts: Record<string, number> = {};
  Object.values(logs || {}).forEach(l => {
    if (!l?.shortfall || !l.date) return;
    const d = new Date(l.date.replace(/-/g, '/'));
    if (isNaN(d.getTime()) || d < since) return;
    const ids = new Set<string>([...(l.shortfall.reasons || []), ...Object.values(l.shortfall.perWorship || {})]);
    ids.forEach(id => { if (id) counts[id] = (counts[id] || 0) + 1; });
  });
  return Object.entries(counts)
    .map(([id, n]) => ({ id, label: reasonLabel(id), days: n }))
    .sort((a, b) => b.days - a.days);
};
