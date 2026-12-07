/**
 * مراجعة المحفوظ القديم: تقسيم القديم على ٧ أيام (الأسبوع يبدأ من الأحد).
 *
 * القاعدة: اللي بيتطلب منك مراجعته بيفضل هو هو لحد ما تعلّمه «تم».
 * - كل شريحة (يوم من الأسبوع) ليها ميعاد بييجي كل أسبوع.
 * - لو ميعاد الشريحة عدّى ووحداتها لسه ما اتعلّمتش، بتفضل في «ورد مستني» وبتظهر كل يوم.
 * - الورد المستني بيتراكم: أيام كتير فايتة بتتجمع مع بعضها، وبيعدّي معاها حدود الأسبوع.
 * - مفيش ورد جديد بيتضاف طول ما فيه ورد مستني؛ الورد بيتجدد بس لما اللي قبله يتعلّم «تم».
 *
 * الدالة دي حسابية صافية: بتقرأ سجل الأيام السابقة عشان تعرف إيه اللي اتذاكر، ومش بتكتب أي حاجة
 * ومش بتلمس النقاط ولا شكل البيانات.
 */

export interface MurajaaItem {
  id: string;
  index: number;
  label: string;
  /** اليوم اللي كان المفروض تتراجع فيه الوحدة دي (للمستني بس) */
  carriedFrom?: { dateKey: string; dayName: string };
}

export interface MurajaaGroup {
  dateKey: string;
  dayName: string;
  items: MurajaaItem[];
}

export interface MurajaaPlan {
  /** ورد النهاردة الجديد — بيظهر بس لما مفيش ورد مستني */
  todayItems: MurajaaItem[];
  /** كل اللي ميعاده عدّى ولسه ما اتعلّمش، الأقدم الأول */
  backlog: MurajaaItem[];
  backlogByDay: MurajaaGroup[];
  total: number;
  quota: number;
  unitLabel: string;
  dayName: string;
  /** أول يوم مسجّل في التطبيق، بيرجع مع الخطة للمراجعة والاختبار */
  earliestLogKey: string | null;
}

export const MURAJA_WEEK_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** عدد الأيام اللي بنبص عليها ورا عشان نعرف الوحدة اتذاكرت ولا لأ */
export const MURAJA_LOOKBACK_DAYS = 7;

const pad2 = (n: number) => String(n).padStart(2, '0');

/** مفتاح اليوم المحلي بصيغة yyyy-MM-dd (نفس صيغة مفاتيح سجل التطبيق) */
export const toDateKey = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** مفتاح يوم التطبيق بعد إزاحة عدد أيام للخلف أو الأمام */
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
  // يوم الأسبوع بيتحسب من يوم التطبيق نفسه (اللي بيتغير مع المغرب)، مش من ساعة الجهاز
  const safeTodayKey = DATE_KEY_RE.test(todayKey) ? todayKey : toDateKey(new Date());
  const todayWeekday = parseDateKey(safeTodayKey).getDay();
  const dayName = MURAJA_WEEK_DAYS[todayWeekday];

  // أول يوم مسجّل في التطبيق: عشان المستخدم الجديد ما يورّثش أيام فاتتة قبل ما يبدأ
  const logKeys = Object.keys(logs || {}).filter((k) => DATE_KEY_RE.test(k)).sort();
  const earliestLogKey = logKeys.length > 0 ? logKeys[0] : null;

  const sliceStart = (weekday: number) => weekday * quota;
  const sliceEnd = (weekday: number) => Math.min((weekday + 1) * quota, total);

  // ميعاد الشريحة: آخر مرة جه فيها اليوم ده في الأسبوع قبل النهاردة
  // (أيام الأسبوع اللي جاية بترجع لأسبوع فات، مش لأسبوع جاي)
  const dueKeyFor = (weekday: number) =>
    shiftDateKey(safeTodayKey, weekday < todayWeekday ? weekday - todayWeekday : weekday - todayWeekday - 7);

  // كل الوحدات اللي اتعلّمت «تم» خلال آخر أسبوع (من غير النهاردة، عشان العنصر يفضل ظاهر
  // متعّلَم في نفس اليوم بدل ما يختفي فجأة وأنت بتدوس)
  const tickedRecently = new Set<string>();
  for (let i = 1; i <= MURAJA_LOOKBACK_DAYS; i++) {
    const key = shiftDateKey(safeTodayKey, -i);
    const done = logs?.[key]?.quran?.tasksCompleted;
    if (done) done.forEach((id) => tickedRecently.add(id));
  }

  const backlogByDay: MurajaaGroup[] = [];
  // مفيش سجل خالص = مفيش دليل على أي يوم فات، فمفيش ورد مستني
  for (let weekday = 0; earliestLogKey && weekday < 7; weekday++) {
    if (weekday === todayWeekday) continue; // ورد النهاردة نفسه بيتعامل معاه تحت
    const start = sliceStart(weekday);
    const end = sliceEnd(weekday);
    if (end <= start) continue;

    const dueKey = dueKeyFor(weekday);
    // لو الميعاد أقدم من أول يوم مسجّل، مفيش دليل إنه فات
    if (dueKey < (earliestLogKey as string)) continue;

    const items: MurajaaItem[] = [];
    for (let p = start; p < end; p++) {
      const id = `mur_${p + 1}`;
      if (tickedRecently.has(id)) continue;
      items.push({
        id,
        index: p,
        label: list[p] ?? '',
        carriedFrom: { dateKey: dueKey, dayName: MURAJA_WEEK_DAYS[weekday] },
      });
    }
    if (items.length > 0) {
      backlogByDay.push({ dateKey: dueKey, dayName: MURAJA_WEEK_DAYS[weekday], items });
    }
  }

  // الأقدم ميعاد الأول
  backlogByDay.sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0));
  const backlog = backlogByDay.flatMap((g) => g.items);

  // ورد النهاردة الجديد بيظهر بس لما مفيش ورد مستني — الورد بيتجدد بالتمام، مش بتغيير اليوم
  const todayItems: MurajaaItem[] = [];
  if (backlog.length === 0) {
    const start = sliceStart(todayWeekday);
    const end = sliceEnd(todayWeekday);
    for (let p = start; p < end; p++) {
      todayItems.push({ id: `mur_${p + 1}`, index: p, label: list[p] ?? '' });
    }
  }

  if (todayItems.length === 0 && backlog.length === 0) return null;

  return {
    todayItems,
    backlog,
    backlogByDay,
    total,
    quota,
    unitLabel,
    dayName,
    earliestLogKey,
  };
}
