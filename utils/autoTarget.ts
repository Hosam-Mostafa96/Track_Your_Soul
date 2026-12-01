import { AppWeights, WeeklyGoalsConfig } from '../types';

/** دقائق افتراضية لكل ليلة قيام / يوم ضحى ووتر عند تحويل الهدف الأسبوعي إلى نقاط (تقدير). */
export const QIYAM_MINUTES_PER_NIGHT = 30;
export const DUHA_WITR_MINUTES_PER_DAY = 15;

export interface AutoTargetRow { id: string; title: string; perDayUnits: number; unit: string; pointsPerUnit: number; points: number }
export interface AutoTargetResult { total: number; rows: AutoTargetRow[]; skipped: string[] }

const pointsPerUnit = (id: string, w: AppWeights): number | null => {
  switch (id) {
    case 'congregation_prayers': return Number(w.fardCongregation) || 0;
    case 'sunnah_prayers': return Number(w.sunnahRawatib) || 0;
    case 'qiyam_nights': return (Number(w.nawafilPerMin) || 0) * QIYAM_MINUTES_PER_NIGHT;
    case 'duha_witr_days': return (Number(w.nawafilPerMin) || 0) * DUHA_WITR_MINUTES_PER_DAY;
    case 'quran_pages': return Number(w.pointsPerPage) || 0;
    case 'quran_hifz_revision': return Number(w.quranRevision) || 0;
    case 'athkar_routine': return Number(w.athkarChecklist) || 0;
    case 'subha_tasbeeh': return Number(w.athkarCounter) || 0;
    case 'fasting_days': return Number(w.fastingDay) || 0;
    case 'knowledge_minutes': return Number(w.knowledgeShari) || 0;
    case 'heart_deeds': return Number(w.heartDeedPoint) || 0;
    default: return null;
  }
};

/** الهدف اليومي بالنقاط = مجموع (هدف الأسبوع ÷ 7) × نقاط الوحدة، للأهداف المفعّلة المعروف وزنها. */
export const computeAutoTarget = (config: WeeklyGoalsConfig, weights: AppWeights): AutoTargetResult => {
  const rows: AutoTargetRow[] = [];
  const skipped: string[] = [];
  (config?.goals || []).filter(g => g.enabled).forEach(g => {
    const ppu = pointsPerUnit(g.id, weights);
    if (ppu === null) { skipped.push(g.title); return; }
    const perDay = (Number(g.target) || 0) / 7;
    rows.push({ id: g.id, title: g.title, perDayUnits: perDay, unit: g.unit, pointsPerUnit: ppu, points: Math.round(perDay * ppu) });
  });
  const total = Math.round(rows.reduce((s, r) => s + r.points, 0) / 100) * 100;
  return { total, rows, skipped };
};
