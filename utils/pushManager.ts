import { ScheduledReminder } from '../types';
import { computeLastLogDate, getNudgeEnabled } from './pushActivity';

export type PushState = 'unsupported' | 'denied' | 'enabled' | 'disabled';

const urlBase64ToUint8Array = (b64: string): Uint8Array => {
  const padding = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

export const isPushSupported = (): boolean =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const getRegistration = async (): Promise<ServiceWorkerRegistration | null> => {
  try { return await navigator.serviceWorker.ready; } catch { return null; }
};

export const getPushState = async (): Promise<PushState> => {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  return sub ? 'enabled' : 'disabled';
};

const toPayload = (reminders: ScheduledReminder[]) =>
  reminders.map(r => ({ id: r.id, title: r.title, message: r.message, time: r.time, daysOfWeek: r.daysOfWeek, enabled: r.enabled }));

const postSubscription = async (sub: PushSubscription, reminders: ScheduledReminder[]): Promise<boolean> => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
  const res = await fetch('/api/push-subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON(), reminders: toPayload(reminders), tz, lastLogDate: computeLastLogDate(), nudge: getNudgeEnabled() })
  });
  return res.ok;
};

export type EnablePushResult = { ok: true } | { ok: false; reason: 'unsupported' | 'denied' | 'not_configured' | 'failed' };

// تفعيل الإشعارات الخارجية: طلب الإذن ثم الاشتراك وإرسال المواعيد للخادم
export const enablePush = async (reminders: ScheduledReminder[]): Promise<EnablePushResult> => {
  if (!isPushSupported()) return { ok: false, reason: 'unsupported' };
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'denied' };
  try {
    const cfg = await fetch('/api/push-config');
    if (!cfg.ok) return { ok: false, reason: 'not_configured' };
    const { publicKey } = await cfg.json();
    const reg = await getRegistration();
    if (!reg) return { ok: false, reason: 'failed' };
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource });
    }
    const saved = await postSubscription(sub, reminders);
    return saved ? { ok: true } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
};

// مزامنة المواعيد مع الخادم عند أي تعديل (إن كان الاشتراك فعّالًا)
export const syncPushReminders = async (reminders: ScheduledReminder[]): Promise<void> => {
  if (!isPushSupported() || Notification.permission !== 'granted') return;
  const reg = await getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (sub) await postSubscription(sub, reminders).catch(() => {});
};

export const disablePush = async (): Promise<void> => {
  const reg = await getRegistration();
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (!sub) return;
  await fetch('/api/push-subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'unsubscribe', subscription: sub.toJSON() })
  }).catch(() => {});
  await sub.unsubscribe();
};
