import { DailyLog, PrayerName, PrayerEntry } from '../types';

// أوسمة الأبرار اليوم (الأوسمة اليومية) — النصوص منقولة حرفيًا من لوحة المتابعة
export interface DailyBadgeInfo {
  id: string;
  title: string;
  desc: string;
  color: string;
}

export const DAILY_BADGES: DailyBadgeInfo[] = [
  { id: 'rawatib', title: 'بيت في الجنة', desc: 'من صلى ثنتي عشرة ركعة..', color: 'from-emerald-400 to-emerald-600' },
  { id: 'fajr', title: 'بشرى الرؤية', desc: 'تستحق رؤية الله في الآخرة', color: 'from-orange-400 to-orange-500' },
  { id: 'istighfar', title: 'مفتاح الرزق', desc: 'فقلت استغفروا ربكم.. يرسل السماء (أنجزت ٥٠٠)', color: 'from-blue-400 to-blue-600' },
  { id: 'fasting', title: 'بعيد عن النار', desc: 'باعد الله وجهه عن النار ٧٠ خريفاً', color: 'from-rose-400 to-rose-600' },
  { id: 'hawqalah', title: 'مفتاح النجاح', desc: 'لا حول ولا قوة إلا بالله كنز الجنة (أنجزت ٥٠٠)', color: 'from-indigo-400 to-indigo-600' },
  { id: 'salawat', title: 'مفتاح القرب من النبي', desc: 'أقربكم مني مجلساً أكثركم صلاة علي (أنجزت ٥٠٠)', color: 'from-pink-400 to-pink-600' },
];

const RAWATIB_IDS = ['fajr_pre', 'dhuhr_pre', 'dhuhr_post', 'maghrib_post', 'isha_post'];

// نفس شروط التفعيل المستخدمة في لوحة المتابعة
export const getDailyBadgeStates = (log: DailyLog | undefined): Record<string, boolean> => {
  if (!log) return {};
  const allUserSunnahs = (Object.values(log.prayers || {}) as PrayerEntry[]).flatMap(p => p.surroundingSunnahIds || []);
  const counters = log.athkar?.counters || {};
  return {
    rawatib: RAWATIB_IDS.every(id => allUserSunnahs.includes(id)),
    fajr: !!log.prayers?.[PrayerName.FAJR]?.performed,
    istighfar: (counters.istighfar || 0) >= 500,
    fasting: !!log.nawafil?.fasting,
    hawqalah: (counters.hawqalah || 0) >= 500,
    salawat: (counters.salawat || 0) >= 500
  };
};
