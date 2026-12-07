/**
 * مراجعة المحفوظ القديم: تقسيم القديم على ٧ أيام (الأسبوع يبدأ من الأحد)،
 * مع ترحيل أي ورد يوم فات من غير مراجعة إلى الأيام اللي بعده بدل ما يضيع.
 *
 * ملاحظة: الدالة دي حسابية بس، مش بتغيّر أي حاجة في السجل (log) ولا في النقاط.
 * بتقرأ سجل الأيام السابقة عشان تعرف إيه اللي اتذاكر وإيه اللي فات.
 */

export interface MurajaaItem {
  id: string;
  index: number;
  label: string;
  /** اليوم اللي كان المفروض يتراجع فيه الورد ده (بيتحدد للمتأخر بس) */
  carriedFrom?: { dateKey: string; dayName: string };
}

export interface MurajaaCarriedGroup {
  dateKey: string;
  dayName: string;
  items: MurajaaItem[];
}

export interface MurajaaPlan {
  /** ورد النهاردة + اللي متأخر من أيام فاتت */
  items: MurajaaItem[];
  /** ورد النهاردة بس (حسب اليوم في الأسبوع) */
  scheduled: MurajaaItem[];
  /** اللي فات من أيام الأسبوع الحالي */
  carried: MurajaaItem[];
  carriedByDay: MurajaaCarriedGroup[];
  total: number;
  quota: number;
  unitLabel: string;
  dayName: string;
}

export const MURAJA_WEEK_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const pad2 = (n: number) => String(n).padStart(2, '0');

/** مفتاح اليوم المحلي بصيغة yyyy-MM-dd (نفس صيغة مفاتيح سجل التطبيق) */
export const toDateKey = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** مفتاح يوم التطبيق (نفس مفتاح السجل) بعد إزاحة عدد أيام للخلف أو الأمام */
const shiftDateKey = (dateKey: string, offsetDays: number): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toDateKey(new Date(y, (m || 1) - 1, (d || 1) + offsetDays));
};

const parseDateKey = (dateKey: string): Date => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export interface MurajaaLogLike {
  quran?: { tasksCompleted?: string[] };
}

export interface ComputeMurajaaOptions {
  /** قائمة الوحدات (أرباع أو صفحات) اللي بيتقسم عليها القديم */
  list: string[];
  /** موضع الحفظ الحالي (نهاية محفوظ اليوم) */
  currentIndex: number;
  /** عدد الوحدات المحمية اللي مش داخلة في مراجعة القديم */
  buffer: number;
  /** مفتاح يوم التطبيق الحالي (نفس صيغة مفاتيح السجل، محسوب من غروب الشمس) */
  todayKey: string;
  unitLabel: string;
  logs?: Record<string, MurajaaLogLike | undefined>;
}

/**
 * خطة مراجعة القديم لليوم:
 * - ورد النهاردة = الشريحة المخصصة لليوم ده من الأسبوع.
 * - المتأخر = أي وحدة كانت مخصصة ليوم فات من نفس الأسبوع ولسه ما اتذاكرتش في أي يوم بعده.
 * - لو القديم لسه ما تجاوزش الـ buffer، بيرجع null (المراجعة ما بدأتش).
 */
export function computeMurajaaPlan({
  list,
  currentIndex,
  buffer,
  todayKey,
  unitLabel,
  logs,
}: ComputeMurajaaOptions): MurajaaPlan | null {
  const total = currentIndex - buffer;
  if (total <= 0) return null;

  const quota = Math.ceil(total / 7);
  // يوم الأسبوع بيتحسب من يوم التطبيق نفسه (اللي بيتغير مع المغرب)، مش من ساعة الجهاز،
  // عشان المراجعة اللي بتتسجل بعد المغرب تتحسب على اليوم الصح
  const safeTodayKey = DATE_KEY_RE.test(todayKey) ? todayKey : toDateKey(new Date());
  const cycleDay = parseDateKey(safeTodayKey).getDay();
  const dayName = MURAJA_WEEK_DAYS[cycleDay];
  const dateKeyForWeekday = (weekday: number) => shiftDateKey(safeTodayKey, weekday - cycleDay);

  // ورد النهاردة
  const start = cycleDay * quota;
  const end = Math.min(start + quota, total);
  const scheduled: MurajaaItem[] = [];
  for (let i = start; i < end; i++) {
    scheduled.push({ id: `mur_${i + 1}`, index: i, label: list[i] ?? '' });
  }

  // أول يوم مسجّل في التطبيق: عشان المستخدم الجديد ما يورّثش أيام فاتتة قبل ما يبدأ
  const logKeys = Object.keys(logs || {}).filter((k) => DATE_KEY_RE.test(k)).sort();
  const earliestKey = logKeys.length > 0 ? logKeys[0] : null;
  // هل الوحدة دي اتذاكرت في أي يوم من أيام الأسبوع اللي فاتت؟
  const doneInPastDays = (index: number): boolean => {
    const id = `mur_${index + 1}`;
    for (let w = 0; w < cycleDay; w++) {
      const log = logs?.[dateKeyForWeekday(w)];
      if (log?.quran?.tasksCompleted?.includes(id)) return true;
    }
    return false;
  };

  const carriedByDay: MurajaaCarriedGroup[] = [];
  for (let w = 0; w < cycleDay && earliestKey; w++) {
    const dateKey = dateKeyForWeekday(w);
    if (earliestKey && dateKey < earliestKey) continue;

    const dayStart = w * quota;
    const dayEnd = Math.min(dayStart + quota, total);
    const items: MurajaaItem[] = [];
    for (let i = dayStart; i < dayEnd; i++) {
      if (doneInPastDays(i)) continue;
      items.push({
        id: `mur_${i + 1}`,
        index: i,
        label: list[i] ?? '',
        carriedFrom: { dateKey, dayName: MURAJA_WEEK_DAYS[w] },
      });
    }
    if (items.length > 0) {
      carriedByDay.push({ dateKey, dayName: MURAJA_WEEK_DAYS[w], items });
    }
  }

  const carried = carriedByDay.flatMap((g) => g.items);
  if (scheduled.length === 0 && carried.length === 0) return null;

  return {
    items: [...scheduled, ...carried],
    scheduled,
    carried,
    carriedByDay,
    total,
    quota,
    unitLabel,
    dayName,
  };
}
