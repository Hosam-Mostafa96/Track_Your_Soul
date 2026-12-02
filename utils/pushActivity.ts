import { calculateTotalScore } from './scoring';

const NUDGE_KEY = 'push_inactivity_nudge';

// تنبيه "لم تسجّل اليوم": مفعّل افتراضيًا لكل المستخدمين، ويمكن إيقافه
export const getNudgeEnabled = (): boolean => {
  try { return localStorage.getItem(NUDGE_KEY) !== 'off'; } catch { return true; }
};

export const setNudgeEnabled = (enabled: boolean): void => {
  try { localStorage.setItem(NUDGE_KEY, enabled ? 'on' : 'off'); } catch {}
};

const pad = (n: number) => String(n).padStart(2, '0');
const todayKey = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// آخر يوم سجّل فيه المستخدم أي شيء (سكور أكبر من صفر)، من التخزين المحلي
export const computeLastLogDate = (): string => {
  try {
    const logs = JSON.parse(localStorage.getItem('worship_logs') || '{}');
    const weights = JSON.parse(localStorage.getItem('worship_weights') || '{}');
    const today = todayKey();
    let last = '';
    for (const key of Object.keys(logs || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key > today || key <= last) continue;
      try { if (calculateTotalScore(logs[key], weights) > 0) last = key; } catch {}
    }
    return last;
  } catch {
    return '';
  }
};

let lastSignature = '';

// يرسل للخادم آخر يوم تسجيل وحالة التنبيه (فقط إن كان الاشتراك فعّالًا)، ويتجاهل التكرار
export const syncPushActivity = async (force = false): Promise<void> => {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    const lastLogDate = computeLastLogDate();
    const nudge = getNudgeEnabled();
    const signature = `${lastLogDate}|${nudge}|${todayKey()}`;
    if (!force && signature === lastSignature) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const res = await fetch('/api/push-subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'activity', subscription: sub.toJSON(), lastLogDate, nudge })
    });
    if (res.ok) lastSignature = signature;
  } catch {}
};

export const startPushActivitySync = (): void => {
  syncPushActivity();
  setInterval(() => { syncPushActivity(); }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncPushActivity();
  });
};
