import { GoogleGenAI } from '@google/genai';

// Vercel serverless function: POST /api/parse-voice
// Parses an Arabic voice transcript of today's worship into a partial DailyLog
// update using Gemini. The API key stays server-side only.
//
// Protection:
//  - Requires a Firebase Auth ID token (Bearer) of a signed-in user; verified
//    against Google's public SecureToken keys for this project.
//  - Best-effort per-user rate limit (in-memory, per function instance).

// Firebase Web API key is public (it ships in the client bundle) and is used
// here only to ask Google's Identity Toolkit whether an ID token is valid.
const FIREBASE_WEB_API_KEY = 'AIzaSyAvo6OoZXa87X-OfqvHGxVFlhL_0SgWaoI';

async function verifyFirebaseIdToken(idToken: string): Promise<string> {
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) return '';
  const data: any = await resp.json().catch(() => null);
  const uid = data?.users?.[0]?.localId;
  return typeof uid === 'string' ? uid : '';
}

const RATE_LIMIT = 10; // requests
const RATE_WINDOW_MS = 60_000; // per minute
const hits = new Map<string, number[]>();

function rateLimited(uid: string): boolean {
  const now = Date.now();
  const arr = (hits.get(uid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (arr.length >= RATE_LIMIT) {
    hits.set(uid, arr);
    return true;
  }
  arr.push(now);
  hits.set(uid, arr);
  return false;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const authHeader = req.headers?.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    res.status(401).json({ error: 'يلزم تسجيل الدخول لاستخدام الإدخال الصوتي.' });
    return;
  }

  const uid = await verifyFirebaseIdToken(token);
  if (!uid) {
    res.status(401).json({ error: 'جلسة الدخول غير صالحة. أعد تسجيل الدخول.' });
    return;
  }

  if (rateLimited(uid)) {
    res.status(429).json({ error: 'عدد كبير من المحاولات. انتظر دقيقة ثم أعد المحاولة.' });
    return;
  }

  const { transcript } = req.body || {};
  if (!transcript || typeof transcript !== 'string' || transcript.length > 2000) {
    res.status(400).json({ error: 'لم يتم توفير نص صالح للتحليل.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'خدمة التحليل غير مهيأة على الخادم.' });
    return;
  }

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `
    أنت مساعد الذكاء الاصطناعي لتطبيق "أوراد" لإدارة العبادات. مهمتك هي قراءة نص منطوق بالذكاء الاصطناعي باللغة العربية يصف العبادات اليومية للمستخدم، وتحويلها إلى كائن JSON يحتوي على الحقول والعبادات المكتملة فقط لإنشاء تحديثات يتم دمجها مع DailyLog الحالي.

    هيكل كائن DailyLog الحالي هو كالتالي:
    {
      prayers: {
        "الفجر": { performed: boolean, inCongregation: boolean, surroundingSunnahIds: string[] },
        "الظهر": { performed: boolean, inCongregation: boolean, surroundingSunnahIds: string[] },
        "العصر": { performed: boolean, inCongregation: boolean, surroundingSunnahIds: string[] },
        "المغرب": { performed: boolean, inCongregation: boolean, surroundingSunnahIds: string[] },
        "العشاء": { performed: boolean, inCongregation: boolean, surroundingSunnahIds: string[] }
      },
      quran: {
        hifzRub: number (عدد أرباع السماع/الحفظ),
        revisionRub: number (عدد أرباع القراءة/المراجعة),
        surahName: string (من السورة وموضعها)
      },
      knowledge: {
        shariDuration: number (طلب علم شرعي بالدقائق),
        readingDuration: number (قراءة عامة بالدقائق),
        readingPages: number (عدد صفحة)
      },
      athkar: {
        checklists: {
          morning: boolean,
          evening: boolean,
          sleep: boolean,
          travel: boolean
        }
      },
      nawafil: {
        duhaDuration: number (صلاة الضحى بالدقائق، مثلاً لو قال صليت الضحى ضع 10),
        witrDuration: number (الوتر بالدقائق مثل 10),
        qiyamDuration: number (قيام الليل بالدقائق مثل 30),
        fasting: boolean (لو قال صائم ضع true)
      },
      jihadFactor: number (معامل المجاهدة: 1.0 أو 1.05 أو 1.1)
    }

    شروط الاستخراج والمنطق:
    1. قم باستخراج العبادات المذكورة في النص فقط. لا تقم بإدراج أي عبادة لم يذكرها المستخدم في الـ JSON.
    2. بالنسبة للصلوات:
       - "صليت الفجر جماعة": { prayers: { "الفجر": { performed: true, inCongregation: true } } }
       - "صليت الظهر": { prayers: { "الظهر": { performed: true } } }
    3. بالنسبة للقرآن:
       - الجزء الواحد يساوى 8 أرباع (revisionRub: 8).
       - نصف جزء يساوى 4 أرباع (revisionRub: 4).
       - ربعين يساوى 2 ربع (revisionRub: 2).
       - إذا قال "قرأت سورة البقرة" أو موضع محدد، ضعه في quran.surahName.
    4. بالنسبة للأذكار:
       - "أذكار الصباح": { athkar: { checklists: { morning: true } } }
       - "أذكار المساء": { athkar: { checklists: { evening: true } } }
       - "أذكار النوم": { athkar: { checklists: { sleep: true } } }
       - "أذكار السفر": { athkar: { checklists: { travel: true } } }
    5. بالنسبة السنن والنوافل:
       - "صليت الضحى": { nawafil: { duhaDuration: 10 } }
       - "صليت الوتر": { nawafil: { witrDuration: 10 } }
       - "صليت قيام الليل": { nawafil: { qiyamDuration: 30 } }
       - "أنا صايم اليوم" أو "صمت": { nawafil: { fasting: true } }

    قم بإرجاع كائن JSON خالص يحتوي على التحديثات المستخرجة فقط بدون كتابة أي كود ماركداون خارجي أو تفسير. فقط كائن JSON صالح.

    نص المستخدم: "${transcript.replace(/"/g, '\\"')}"
  `;

  // Speed: this is a short extraction task, so use the fastest current model
  // (gemini-3.5-flash-lite: minimal thinking by default, per Google's thinking docs)
  // and cap each attempt, falling back to a second model instead of waiting long.
  const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];
  const ATTEMPT_TIMEOUT_MS = 12_000;

  const callModel = (model: string) =>
    Promise.race([
      ai.models.generateContent({
        model,
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`timeout after ${ATTEMPT_TIMEOUT_MS}ms (${model})`)), ATTEMPT_TIMEOUT_MS)
      ),
    ]);

  try {
    let response: any = null;
    let lastError: unknown = null;
    for (const model of MODELS) {
      try {
        response = await callModel(model);
        break;
      } catch (err) {
        lastError = err;
        console.error(`parse-voice: ${model} failed`, err);
      }
    }
    if (!response) throw lastError || new Error('no response');

    const responseText = response.text || '';
    const cleanJsonStr = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    const updates = JSON.parse(cleanJsonStr);

    res.status(200).json({ updates });
  } catch (error) {
    console.error('Gemini processing error on server:', error);
    res.status(500).json({ error: 'حدث خطأ غير متوقع أثناء معالجة العبارة على الخادم.' });
  }
}

