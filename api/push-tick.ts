import crypto from 'node:crypto';
import { redis, sendPush, localNow } from './_push.js';

const NUDGE_MINUTES = 21 * 60; // 21:00
const NUDGE_MAX_STREAK = 7;    // يتوقف بعد 7 أيام متتالية دون استجابة حتى لا يزعج

// يُستدعى كل دقيقة من خدمة cron خارجية، ويرسل التذكيرات المستحقة
export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET || '';
  const given = String(req.headers?.authorization || '');
  const expected = `Bearer ${secret}`;
  const ok = secret.length >= 16 && given.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return res.status(401).json({ error: 'unauthorized' });

  let sent = 0, removed = 0, checked = 0;
  try {
    const ids: string[] = (await redis('SMEMBERS', 'push:subs')) || [];
    for (const id of ids) {
      const raw = await redis('GET', `push:sub:${id}`);
      if (!raw) { await redis('SREM', 'push:subs', id); continue; }
      const rec = JSON.parse(raw);
      checked++;
      const now = localNow(rec.tz);
      // تنبيه عدم التسجيل: الساعة 9 مساءً بتوقيت المستخدم، مرة واحدة يوميًا، إن لم يسجّل شيئًا اليوم
      if (rec.nudge !== false && now.minutes >= NUDGE_MINUTES && now.minutes - NUDGE_MINUTES <= 3 && rec.lastLogDate !== now.date) {
        const cnt = parseInt((await redis('GET', `push:nudgecnt:${id}`)) || '0', 10);
        const firstNudge = cnt < NUDGE_MAX_STREAK
          ? await redis('SET', `push:nudge:${id}:${now.date}`, '1', 'NX', 'EX', 172800)
          : null;
        if (firstNudge === 'OK') {
          const status = await sendPush(rec.sub, { title: 'أوراد 🌙', body: 'لم تسجّل عباداتك اليوم. ادخل وسجّل ولو القليل، فالقليل الدائم أحب إلى الله.', tag: 'inactivity', url: '/' });
          if (status === 404 || status === 410) {
            await redis('SREM', 'push:subs', id);
            await redis('DEL', `push:sub:${id}`);
            removed++;
            continue;
          }
          if (status >= 200 && status < 300) { sent++; await redis('INCR', `push:nudgecnt:${id}`); await redis('EXPIRE', `push:nudgecnt:${id}`, 2592000); }
        }
      }
      for (const r of rec.reminders || []) {
        if (!r.enabled || !(r.daysOfWeek || []).includes(now.dow)) continue;
        const [h, m] = String(r.time).split(':').map(Number);
        const diff = now.minutes - (h * 60 + m);
        if (diff < 0 || diff > 3) continue; // نافذة 3 دقائق لتحمّل تأخر الـ cron
        const first = await redis('SET', `push:sent:${id}:${r.id}:${now.date}`, '1', 'NX', 'EX', 172800);
        if (first !== 'OK') continue;
        const status = await sendPush(rec.sub, { title: `⏰ تذكير: ${r.title}`, body: r.message, tag: r.id, url: '/' });
        if (status === 404 || status === 410) {
          await redis('SREM', 'push:subs', id);
          await redis('DEL', `push:sub:${id}`);
          removed++;
          break;
        }
        if (status >= 200 && status < 300) sent++;
      }
    }
    return res.status(200).json({ ok: true, checked, sent, removed });
  } catch (e: any) {
    return res.status(500).json({ error: String(e?.message || 'error') });
  }
}
