import crypto from 'node:crypto';

// ===== تخزين (Upstash Redis عبر REST — متغيرات البيئة تضيفها Vercel تلقائيًا) =====
const REDIS_URL = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const REDIS_TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

export const redis = async (...cmd: (string | number)[]): Promise<any> => {
  const url = REDIS_URL();
  const token = REDIS_TOKEN();
  if (!url || !token) throw new Error('redis_not_configured');
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd)
  });
  const j: any = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
};

// ===== أدوات base64url =====
export const b64u = (buf: Buffer): string => buf.toString('base64url');
export const fromB64u = (s: string): Buffer => Buffer.from(s, 'base64url');

// ===== مفاتيح VAPID =====
const vapidKeys = () => {
  const pub = process.env.VAPID_PUBLIC_KEY || '';
  const priv = process.env.VAPID_PRIVATE_KEY || '';
  if (!pub || !priv) throw new Error('vapid_not_configured');
  return { pub, priv };
};
export const getVapidPublicKey = (): string => vapidKeys().pub;

const vapidAuthHeader = (audience: string): string => {
  const { pub, priv } = vapidKeys();
  const pubBuf = fromB64u(pub); // 65 bytes: 0x04 | x | y
  const jwk = { kty: 'EC', crv: 'P-256', d: priv, x: b64u(pubBuf.subarray(1, 33)), y: b64u(pubBuf.subarray(33, 65)) };
  const key = crypto.createPrivateKey({ key: jwk as any, format: 'jwk' });
  const header = b64u(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(Buffer.from(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: process.env.VAPID_SUBJECT || 'mailto:admin@awrad.app'
  })));
  const data = `${header}.${claims}`;
  const sig = crypto.sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${data}.${b64u(sig)}, k=${pub}`;
};

// ===== تشفير الحمولة (RFC 8291 — aes128gcm) =====
export const encryptPayload = (payload: Buffer, uaPublicB64: string, authB64: string): Buffer => {
  const uaPublic = fromB64u(uaPublicB64);
  const auth = fromB64u(authB64);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secret, auth, keyInfo, 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, encrypted]);
};

export interface StoredSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

// يرجّع حالة HTTP من خدمة الدفع (201 = نجاح، 404/410 = اشتراك منتهي)
export const sendPush = async (sub: StoredSubscription, message: object): Promise<number> => {
  const body = encryptPayload(Buffer.from(JSON.stringify(message)), sub.keys.p256dh, sub.keys.auth);
  const audience = new URL(sub.endpoint).origin;
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: vapidAuthHeader(audience),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '3600',
      Urgency: 'high'
    },
    body: body as unknown as BodyInit
  });
  return r.status;
};

// السماح فقط بخدمات الدفع المعروفة (منع استخدام الخادم لطلبات لعناوين أخرى)
export const isAllowedPushEndpoint = (endpoint: string): boolean => {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:') return false;
    return ['googleapis.com', 'mozilla.com', 'push.apple.com', 'notify.windows.com', 'windows.com'].some(
      s => u.hostname === s || u.hostname.endsWith('.' + s)
    );
  } catch { return false; }
};

export const subId = (endpoint: string): string =>
  crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

// الوقت المحلي حسب المنطقة الزمنية للمستخدم
export const localNow = (tz: string, d = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short'
  }).formatToParts(d);
  const get = (t: string) => parts.find(p => p.type === t)?.value || '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    minutes: (parseInt(get('hour'), 10) % 24) * 60 + parseInt(get('minute'), 10),
    dow: days.indexOf(get('weekday')),
    date: `${get('year')}-${get('month')}-${get('day')}`
  };
};
