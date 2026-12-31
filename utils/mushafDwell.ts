// الاحتساب التلقائي لصفحة المصحف: تُحتسب الصفحة مقروءة في ورد اليوم
// بعد مكوث فعلي 30 ثانية عليها والتطبيق ظاهر في المقدمة.
// وقت إخفاء التطبيق أو قفل الشاشة لا يُحتسب، والتقليب السريع لا يحتسب شيئًا.

export const MUSHAF_DWELL_MS = 30_000;

// أقصى ما يُحتسب من نبضة واحدة، حتى لا تُحتسب قفزة زمنية بعد نوم الجهاز
// أو تجميد المؤقتات في الخلفية كأنها قراءة.
const MAX_TICK_MS = 1_000;

/**
 * يراكم زمن المكوث الظاهر فقط.
 * @param accumulatedMs ما تراكم حتى الآن لهذه الصفحة
 * @param deltaMs الزمن منذ النبضة السابقة
 * @param visible هل التطبيق ظاهر في المقدمة الآن
 */
export function accumulateDwellMs(
  accumulatedMs: number,
  deltaMs: number,
  visible: boolean,
): number {
  if (!visible) return accumulatedMs;
  const counted = Math.max(0, Math.min(deltaMs, MAX_TICK_MS));
  return Math.min(MUSHAF_DWELL_MS, accumulatedMs + counted);
}

export function isDwellComplete(accumulatedMs: number): boolean {
  return accumulatedMs >= MUSHAF_DWELL_MS;
}

export function dwellRemainingSeconds(accumulatedMs: number): number {
  return Math.max(0, Math.ceil((MUSHAF_DWELL_MS - accumulatedMs) / 1000));
}
