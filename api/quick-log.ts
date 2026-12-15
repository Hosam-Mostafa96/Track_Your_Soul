import crypto from 'node:crypto';
import { redis } from './_push.js';

// ===== التسجيل السريع من الشاشة الرئيسية =====
// الرابط نفسه هو السر: مفيش حسابات ولا مفاتيح جديدة.
// التطبيق يولّد توكنًا عشوائيًا ويحفظه في المتصفح، والخادم يشتغل على بصمته فقط.
// GET  ?token=..&log=fajr&format=text   ← ضغطة زر من الويدجت
// GET  ?token=..&action=pending         ← التطبيق يسحب ما سُجّل من برا
// POST {action:'state', token, state}   ← التطبيق يرفع درجة اليوم للعرض
// GET  ?token=..&action=state&format=text
// GET  ?token=..&action=ping&format=text

const LOG_TTL = 60 * 60 * 24 * 60; // 60 يومًا
const STATE_TTL = 60 * 60 * 24 * 30; // 30 يومًا
const MAX_ENTRIES = 200;

const keyFor = (token: string) => crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);
const isValidToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{24,128}$/.test(t);

const KINDS: Record<string, string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
  athkar_morning: 'أذكار الصباح',
  athkar_evening: 'أذكار المساء',
};

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  const params: Record<string, any> = { ...(req.query || {}) };
  if (req.body && typeof req.body === 'object') {
    Object.assign(params, req.body);
  } else if (typeof req.body === 'string' && req.body.trim().startsWith('{')) {
    try { Object.assign(params, JSON.parse(req.body)); } catch (_) {}
  }

  const token = String(params.token || '');
  if (!isValidToken(token)) {
    res.status(401).json({ ok: false, error: 'invalid_token' });
    return;
  }

  const text = String(params.format || '') === 'text';
  const key = keyFor(token);
  const action = String(params.action || (params.log ? 'log' : 'ping'));

  const reply = (status: number, body: any, message?: string) => {
    if (text && message) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.status(status).send(message);
      return;
    }
    res.status(status).json(body);
  };

  try {
    if (action === 'log') {
      const kind = String(params.log || params.kind || '');
      const label = KINDS[kind];
      if (!label) { reply(400, { ok: false, error: 'unknown_kind' }, 'نوع غير معروف'); return; }
      const entry = { id: crypto.randomUUID(), ts: Date.now(), kind };
      await redis('RPUSH', `ql:log:${key}`, JSON.stringify(entry));
      await redis('LTRIM', `ql:log:${key}`, -MAX_ENTRIES, -1);
      await redis('EXPIRE', `ql:log:${key}`, LOG_TTL);
      reply(200, { ok: true, entry }, `تم تسجيل ${label} ✓`);
      return;
    }

    if (action === 'pending') {
      const raw: string[] = (await redis('LRANGE', `ql:log:${key}`, 0, -1)) || [];
      const entries = raw
        .map((s) => { try { return JSON.parse(s); } catch (_) { return null; } })
        .filter(Boolean);
      reply(200, { ok: true, entries }, String(entries.length));
      return;
    }

    if (action === 'state') {
      if (req.method === 'POST' && params.state) {
        const s = typeof params.state === 'string' ? JSON.parse(params.state) : params.state;
        const state = {
          date: String(s && s.date ? s.date : '').slice(0, 10),
          score: Number(s && s.score) || 0,
          target: Number(s && s.target) || 0,
          updatedAt: Date.now(),
        };
        await redis('SET', `ql:state:${key}`, JSON.stringify(state), 'EX', STATE_TTL);
        reply(200, { ok: true, state }, 'تم');
        return;
      }
      const raw = await redis('GET', `ql:state:${key}`);
      const state = raw ? JSON.parse(raw) : null;
      const fmt = (n: number) => Number(n || 0).toLocaleString('en-US');
      reply(
        200,
        { ok: true, state },
        state
          ? `درجتك ${fmt(state.score)} من ${fmt(state.target)}\n${state.date}`
          : 'لسه مفيش درجة مسجّلة، افتح أوراد مرة وهتظهر.'
      );
      return;
    }

    if (action === 'ping') {
      reply(200, { ok: true }, 'الرابط شغال ✓');
      return;
    }

    reply(400, { ok: false, error: 'unknown_action' }, 'طلب غير معروف');
  } catch (e: any) {
    const message = String((e && e.message) || 'server_error');
    if (message === 'redis_not_configured') {
      reply(503, { ok: false, error: message }, 'التخزين مش متظبط على السيرفر');
      return;
    }
    reply(500, { ok: false, error: message }, 'حصل خطأ: ' + message);
  }
}
