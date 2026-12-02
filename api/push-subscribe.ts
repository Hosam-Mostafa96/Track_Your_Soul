import { redis, isAllowedPushEndpoint, subId } from './_push.js';

const sanitizeReminders = (list: any): any[] => {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 60).map((r: any) => ({
    id: String(r?.id || '').slice(0, 80),
    title: String(r?.title || '').slice(0, 200),
    message: String(r?.message || '').slice(0, 500),
    time: /^\d{2}:\d{2}$/.test(String(r?.time)) ? String(r.time) : '',
    daysOfWeek: Array.isArray(r?.daysOfWeek) ? r.daysOfWeek.filter((n: any) => Number.isInteger(n) && n >= 0 && n <= 6) : [0, 1, 2, 3, 4, 5, 6],
    enabled: !!r?.enabled
  })).filter((r: any) => r.id && r.time);
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  try {
    const { action, subscription, reminders, tz, lastLogDate, nudge } = req.body || {};
    const endpoint = subscription?.endpoint;
    if (typeof endpoint !== 'string' || !isAllowedPushEndpoint(endpoint)) return res.status(400).json({ error: 'bad_endpoint' });
    const id = subId(endpoint);
    if (action === 'unsubscribe') {
      await redis('SREM', 'push:subs', id);
      await redis('DEL', `push:sub:${id}`);
      return res.status(200).json({ ok: true });
    }
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(lastLogDate)) ? String(lastLogDate) : '';
    if (action === 'activity') {
      const prevRaw = await redis('GET', `push:sub:${id}`);
      if (!prevRaw) return res.status(404).json({ error: 'not_subscribed' });
      const prev = JSON.parse(prevRaw);
      if (cleanDate !== (prev.lastLogDate || '')) await redis('DEL', `push:nudgecnt:${id}`);
      prev.lastLogDate = cleanDate;
      prev.nudge = nudge !== false;
      prev.updatedAt = Date.now();
      await redis('SET', `push:sub:${id}`, JSON.stringify(prev));
      return res.status(200).json({ ok: true });
    }
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;
    if (typeof p256dh !== 'string' || typeof auth !== 'string') return res.status(400).json({ error: 'bad_keys' });
    let zone = 'Africa/Cairo';
    try { new Intl.DateTimeFormat('en-GB', { timeZone: String(tz) }); zone = String(tz); } catch {}
    const record = { sub: { endpoint, keys: { p256dh, auth } }, tz: zone, reminders: sanitizeReminders(reminders), lastLogDate: cleanDate, nudge: nudge !== false, updatedAt: Date.now() };
    await redis('SET', `push:sub:${id}`, JSON.stringify(record));
    await redis('SADD', 'push:subs', id);
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(e?.message === 'redis_not_configured' ? 503 : 500).json({ error: String(e?.message || 'error') });
  }
}
