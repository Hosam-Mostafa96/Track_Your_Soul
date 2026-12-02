import { DailyLog } from '../types';

// Deep-merges the partial updates returned by /api/parse-voice into a DailyLog.
// Only known keys are applied; anything else is ignored.
export function mergeVoiceUpdates(log: DailyLog, updates: any): DailyLog {
  const next: any = { ...log };
  if (!updates || typeof updates !== 'object') return next;

  if (updates.prayers && typeof updates.prayers === 'object') {
    next.prayers = { ...(next.prayers || {}) };
    for (const [name, data] of Object.entries<any>(updates.prayers)) {
      const existing = (next.prayers as any)[name] || {};
      (next.prayers as any)[name] = { ...existing, ...data };
    }
  }

  for (const section of ['quran', 'knowledge', 'nawafil'] as const) {
    if (updates[section] && typeof updates[section] === 'object') {
      next[section] = { ...((next as any)[section] || {}), ...updates[section] };
    }
  }

  if (updates.athkar && typeof updates.athkar === 'object') {
    next.athkar = { ...(next.athkar || {}) };
    if (updates.athkar.checklists && typeof updates.athkar.checklists === 'object') {
      (next.athkar as any).checklists = {
        ...((next.athkar as any).checklists || {}),
        ...updates.athkar.checklists,
      };
    }
  }

  if (typeof updates.jihadFactor === 'number') {
    next.jihadFactor = updates.jihadFactor;
  }

  return next;
}
