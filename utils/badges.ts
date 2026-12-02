import { format, addDays, parseISO, differenceInCalendarDays } from 'date-fns';
import { DailyLog, AppWeights } from '../types';
import { calculateTotalScore } from './scoring';

export interface BadgeDefinition {
  id: string;
  daysRequired: number;
  title: string;
  subtitle: string;
  description: string;
  hadith: string;
  hadithSource: string;
  tier: 'silver' | 'bronze' | 'gold' | 'emerald' | 'amber' | 'royal';
  isMajor?: boolean; // Highlighted 30-day badge
}

export const BADGES_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'streak_7',
    daysRequired: 7,
    title: 'وسام البداية المباركة',
    subtitle: '٧ أيام متتالية من الورد',
    description: 'إتمام أسبوع كامل من المداومة والاستقامة على الأوراد دون انقطاع.',
    hadith: '«سَدِّدُوا وَقَارِبُوا، وَاعْلَمُوا أَنْ لَنْ يُنَجِّيَ أَحَدًا مِنْكُمْ عَمَلُهُ»',
    hadithSource: 'صحيح البخاري',
    tier: 'bronze'
  },
  {
    id: 'streak_14',
    daysRequired: 14,
    title: 'وسام المجاهدة والمصابرة',
    subtitle: '١٤ يوماً متتالياً من الورد',
    description: 'تثبيت عادة العبادة لأسبوعين متصلين ومجاهدة النفس في ذات الله.',
    hadith: '«وَالَّذِينَ جَاهَدُوا فِينَا لَنَهْدِيَنَّهُمْ سُبُلَنَا وَإِنَّ اللَّهَ لَمَعَ الْمُحْسِنِينَ»',
    hadithSource: 'سورة العنكبوت: ٦٩',
    tier: 'silver'
  },
  {
    id: 'streak_30',
    daysRequired: 30,
    title: 'وسام الثبات الراسخ (تاج الثلاثين يوماً)',
    subtitle: '٣٠ يوماً متتالياً من الالتزام التام بالورد',
    description: 'أتممت شهراً كاملاً متواصلاً من العبادة والذكر والقرآن، وهو أمارة الاستقامة ورسوخ الإيمان.',
    hadith: '«أَحَبُّ الأَعْمَالِ إِلَى اللهِ أَدْوَمُهَا وَإِنْ قَلَّ»',
    hadithSource: 'صحيح مسلم',
    tier: 'gold',
    isMajor: true
  },
  {
    id: 'streak_40',
    daysRequired: 40,
    title: 'وسام أربعينية الصالحين',
    subtitle: '٤٠ يوماً متتالياً من الورد',
    description: 'بلوغ أربعين يوماً من المداومة الإيمانية الخالصة اقتداءً بمنهج التزكية.',
    hadith: '«مَنْ صَلَّى لِلَّهِ أَرْبَعِينَ يَوْمًا فِي جَمَاعَةٍ يُدْرِكُ التَّكْبِيرَةَ الأُولَى كُتِبَتْ لَهُ بَرَاءَتَانِ»',
    hadithSource: 'سنن الترمذي',
    tier: 'emerald'
  },
  {
    id: 'streak_60',
    daysRequired: 60,
    title: 'وسام عابد الدهر',
    subtitle: '٦٠ يوماً متتالياً من الورد',
    description: 'شهران متصلان من الإقبال والخشوع وبناء الحصن الإيماني المتين.',
    hadith: '«إِنَّ لِكُلِّ عَمَلٍ شِرَّةً، وَلِكُلِّ شِرَّةٍ فَتْرَةً، فَمَنْ كَانَتْ فَتْرَتُهُ إِلَى سُنَّتِي فَقَدِ اهْتَدَى»',
    hadithSource: 'مسند أحمد',
    tier: 'amber'
  },
  {
    id: 'streak_100',
    daysRequired: 100,
    title: 'وسام المئة الذهبي',
    subtitle: '١٠٠ يوم متتالٍ من الورد',
    description: 'مائة يوم كاملة من رسوخ الطاعة ونور الذكر، نسأل الله حسن الخاتمة والقبول.',
    hadith: '«يَا أَيُّهَا الَّذِينَ آمَنُوا اصْبِرُوا وَصَابِرُوا وَرَابِطُوا وَاتَّقُوا اللَّهَ لَعَلَّكُمْ تُفْلِحُونَ»',
    hadithSource: 'سورة آل عمران: ٢٠٠',
    tier: 'royal'
  }
];

export interface StreakStats {
  currentStreak: number;
  bestStreak: number;
  totalDays: number;
  maxConsecutive: number;
}

// هل يُحتسب هذا اليوم يوم التزام؟ (نفس منطق صفحة الأوسمة)
export const isCommittedDay = (log: DailyLog | undefined, weights: AppWeights): boolean => {
  if (!log) return false;
  const score = calculateTotalScore(log, weights);
  if (score > 0) return true;
  const prayersDone = Object.values(log.prayers || {}).some(p => p.performed);
  if (prayersDone) return true;
  const quranDone = (log.quran?.readPages?.length || 0) > 0 || (log.quran?.hifzRub || 0) > 0 || (log.quran?.revisionRub || 0) > 0 || !!log.quran?.todayPortion;
  if (quranDone) return true;
  const athkarDone = Object.values(log.athkar?.checklists || {}).some(Boolean);
  if (athkarDone) return true;
  const knowledgeDone = (log.knowledge?.shariDuration || 0) + (log.knowledge?.readingDuration || 0) + (log.knowledge?.audioDuration || 0) + (log.knowledge?.readingPages || 0) > 0;
  return knowledgeDone;
};

// حساب التتابع الحالي وأطول تتابع — مستخرج من BadgesSection لإعادة استخدامه في رصد فتح الأوسمة لحظة التسجيل
export const computeStreakStats = (logs: Record<string, DailyLog>, weights: AppWeights): StreakStats => {
  const dates = Object.keys(logs).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (dates.length === 0) {
    return { currentStreak: 0, bestStreak: 0, totalDays: 0, maxConsecutive: 0 };
  }

  const committedDates = new Set<string>();
  dates.forEach(d => {
    if (isCommittedDay(logs[d], weights)) {
      committedDates.add(d);
    }
  });

  const totalDays = committedDates.size;

  // حساب التتابع الحالي backwards from today
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  const yesterdayStr = format(addDays(today, -1), 'yyyy-MM-dd');

  let currentStreak = 0;
  const checkStart = committedDates.has(todayStr) ? today : (committedDates.has(yesterdayStr) ? addDays(today, -1) : null);

  if (checkStart) {
    let curr = checkStart;
    while (committedDates.has(format(curr, 'yyyy-MM-dd'))) {
      currentStreak++;
      curr = addDays(curr, -1);
    }
  }

  // حساب أطول تتابع تاريخي
  let bestStreak = 0;
  const sortedCommitted = Array.from(committedDates).sort();
  let tempStreak = 0;
  let prevDate: Date | null = null;

  for (const dStr of sortedCommitted) {
    const d = parseISO(dStr);
    if (prevDate) {
      const diff = differenceInCalendarDays(d, prevDate);
      if (diff === 1) {
        tempStreak++;
      } else if (diff > 1) {
        tempStreak = 1;
      }
    } else {
      tempStreak = 1;
    }
    prevDate = d;
    bestStreak = Math.max(bestStreak, tempStreak);
  }

  const maxConsecutive = Math.max(currentStreak, bestStreak);

  return {
    currentStreak,
    bestStreak,
    totalDays,
    maxConsecutive
  };
};

// الأوسمة التي فُتحت عند الانتقال من تتابع سابق إلى تتابع جديد (مرتبة تصاعديًا حسب الأيام المطلوبة)
export const getNewlyUnlockedBadges = (prevStreak: number, newStreak: number): BadgeDefinition[] => {
  return BADGES_DEFINITIONS
    .filter(b => prevStreak < b.daysRequired && newStreak >= b.daysRequired)
    .sort((a, b) => a.daysRequired - b.daysRequired);
};
