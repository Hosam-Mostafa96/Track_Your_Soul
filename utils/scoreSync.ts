// تحديث نقاط المتصدرين تلقائيًا دون دخول صفحة المنافسة.
//
// المشكلة الأصلية: نقاط المستخدم لا تُكتب في شيت Google إلا من داخل صفحة
// المتصدرين نفسها (طلب getStats الذي يحمل النقاط ويرد بالقائمة)، فمن سجّل
// عباداته ولم يدخل الصفحة بقيت درجته في الشيت قديمة أو غائبة عن الترتيب.
//
// هذا المجدول يستقبل لقطة النقاط الحالية كلما تغيّرت، ويجمع التغيرات
// المتتالية (نقرات العدّادات) في إرسال واحد بأحدث قيمة، بحد أدنى بين
// الإرسالات حتى لا نغرق Apps Script، وإعادة محاولة عند الفشل، وإرسال
// فوري بـ sendBeacon عند إخفاء الصفحة/إغلاقها حتى لا تضيع آخر درجة.

export interface ScoreSnapshot {
  email: string;
  name: string;
  /** تاريخ اليوم الشرعي المعروض، حتى تُرسل درجة اليوم الجديد ولو تساوت مع أمس */
  date: string;
  score: number;
}

export const scoreSnapshotKey = (s: ScoreSnapshot): string =>
  `${s.email.toLowerCase().trim()}|${s.date}|${s.score}|${s.name.trim()}`;

export interface ScoreSyncOptions {
  /** يرسل اللقطة فعليًا، ويعيد true فقط عند تأكيد النجاح من الخادم */
  send: (snapshot: ScoreSnapshot) => Promise<boolean>;
  /** تأخير تجميع التغيرات المتتالية قبل الإرسال */
  debounceMs?: number;
  /** أقصى انتظار من أول تغيّر معلّق مهما استمرت النقرات */
  maxWaitMs?: number;
  /** حد أدنى بين إرسالين متتاليين */
  minIntervalMs?: number;
  /** تأخير إعادة المحاولة بعد فشل */
  retryMs?: number;
  /** مفتاح آخر لقطة أُرسلت بنجاح في جلسة سابقة (من التخزين المحلي) */
  initialSentKey?: string;
  /** يُستدعى بعد كل إرسال ناجح لحفظ المفتاح */
  onSent?: (key: string) => void;
}

export class ScoreSyncScheduler {
  private readonly send: (snapshot: ScoreSnapshot) => Promise<boolean>;
  private readonly debounceMs: number;
  private readonly maxWaitMs: number;
  private readonly minIntervalMs: number;
  private readonly retryMs: number;
  private readonly onSent?: (key: string) => void;

  private latest: ScoreSnapshot | null = null;
  private lastSentKey: string;
  private lastSentAt = 0;
  private pendingSince: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlightKey: string | null = null;
  private disposed = false;

  constructor(options: ScoreSyncOptions) {
    this.send = options.send;
    this.debounceMs = options.debounceMs ?? 4000;
    this.maxWaitMs = options.maxWaitMs ?? 30000;
    this.minIntervalMs = options.minIntervalMs ?? 15000;
    this.retryMs = options.retryMs ?? 30000;
    this.lastSentKey = options.initialSentKey ?? '';
    this.onSent = options.onSent;
  }

  /** لقطة جديدة، أو null عند تعطيل المزامنة/غياب المستخدم/تشغيل المؤقّت */
  notify(snapshot: ScoreSnapshot | null): void {
    if (this.disposed) return;
    this.latest = snapshot;
    if (!snapshot || scoreSnapshotKey(snapshot) === this.lastSentKey) {
      this.pendingSince = null;
      this.clearTimer();
      return;
    }
    if (this.pendingSince === null) this.pendingSince = Date.now();
    this.schedule();
  }

  /** عند عودة الاتصال أو رجوع التطبيق للواجهة: أرسل المعلّق دون انتظار طويل */
  resume(): void {
    if (this.disposed || !this.latest) return;
    if (scoreSnapshotKey(this.latest) === this.lastSentKey) return;
    if (this.pendingSince === null) this.pendingSince = Date.now();
    this.schedule(0);
  }

  /**
   * عند إخفاء الصفحة/إغلاقها: أرسل أحدث درجة بـ beacon إن لم تصل بعد.
   * لا نعدّها مرسلة يقينًا، فيُعاد تأكيدها عند الفتح التالي، لكن الشيت
   * يكون قد تحدّث فعلًا حتى لو أُغلق التطبيق فورًا.
   */
  flushBeacon(beacon: (snapshot: ScoreSnapshot) => boolean): boolean {
    if (this.disposed || !this.latest) return false;
    const key = scoreSnapshotKey(this.latest);
    if (key === this.lastSentKey || key === this.inFlightKey) return false;
    let sent = false;
    try {
      sent = beacon(this.latest);
    } catch (e) {
      sent = false;
    }
    if (sent) this.clearTimer();
    return sent;
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private schedule(extraDelayMs?: number): void {
    this.clearTimer();
    const now = Date.now();
    let delay = extraDelayMs ?? this.debounceMs;
    // نقرات مستمرة لا تؤجل الإرسال بلا نهاية (لا ينطبق على تأخير إعادة المحاولة)
    if (extraDelayMs === undefined && this.pendingSince !== null) {
      const maxRemaining = this.maxWaitMs - (now - this.pendingSince);
      delay = Math.min(delay, Math.max(0, maxRemaining));
    }
    // احترام الحد الأدنى بين الإرسالات حمايةً لحصة Apps Script
    if (this.lastSentAt > 0) {
      const intervalRemaining = this.minIntervalMs - (now - this.lastSentAt);
      delay = Math.max(delay, intervalRemaining);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.sendNow();
    }, Math.max(0, delay));
  }

  private async sendNow(): Promise<void> {
    if (this.disposed || !this.latest || this.inFlightKey !== null) return;
    const snapshot = this.latest;
    const key = scoreSnapshotKey(snapshot);
    if (key === this.lastSentKey) {
      this.pendingSince = null;
      return;
    }
    this.inFlightKey = key;
    this.lastSentAt = Date.now();
    let ok = false;
    try {
      ok = await this.send(snapshot);
    } catch (e) {
      ok = false;
    }
    this.inFlightKey = null;
    if (this.disposed) return;
    if (ok) {
      this.lastSentKey = key;
      try {
        this.onSent?.(key);
      } catch (e) {}
      if (this.latest && scoreSnapshotKey(this.latest) === key) {
        this.pendingSince = null;
        return;
      }
      // تغيّرت الدرجة أثناء الإرسال: أرسل الأحدث بعد الحد الأدنى
      this.schedule();
    } else {
      // فشل (انقطاع/خادم): أعد المحاولة لاحقًا، وresume عند عودة الاتصال يقدّمها
      this.schedule(this.retryMs);
    }
  }
}
