/** حدود الاقتراح التلقائي لحالة القلب كنسبة من هدف اليوم: 90+ سكينة، 75 إلى 90 منشرح، 50 إلى 75 عادي، 30 إلى 50 قلق، أقل من 30 ضيق. */
export const suggestMoodFromScore = (score: number, target: number): number => {
  if (!(target > 0)) return 3;
  const pct = (score / target) * 100;
  if (pct >= 90) return 5;
  if (pct >= 75) return 4;
  if (pct >= 50) return 3;
  if (pct >= 30) return 2;
  return 1;
};

export const MOOD_SIGNS: { id: string; label: string }[] = [
  { id: 'prayer_sharh', label: 'انشراح عند الصلاة' },
  { id: 'dhikr_sweetness', label: 'حلاوة في الذكر' },
  { id: 'rida', label: 'رضا بالقضاء' },
  { id: 'light_soul', label: 'خفة نفس' },
  { id: 'khashya_tears', label: 'بكاء من خشية' },
];
