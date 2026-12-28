// كشف نطق محلي: يحوّل مستوى الصوت (RMS) إلى نطقات منفصلة بوقفات،
// دون حفظ أي تسجيل أو إرسال الصوت لأي خادم.
export interface VoiceBurst {
  durationMs: number;
  peak: number;
}

export class VoiceBurstDetector {
  private noiseFloor = 0.008;
  private speaking = false;
  private burstStart = 0;
  private lastVoiceAt = 0;
  private peak = 0;

  constructor(
    private minDurationMs = 280,
    private silenceGapMs = 420,
  ) {}

  /** يغذّي عينة مستوى صوت، ويعيد النطقة عند اكتمالها بعد وقفة. */
  feed(rms: number, now: number): VoiceBurst | null {
    const threshold = Math.max(0.022, this.noiseFloor * 3.2);
    const isVoice = rms > threshold;

    if (isVoice) {
      if (!this.speaking) {
        this.speaking = true;
        this.burstStart = now;
        this.peak = rms;
      }
      this.peak = Math.max(this.peak, rms);
      this.lastVoiceAt = now;
      return null;
    }

    // تحديث أرضية الضوضاء ببطء أثناء الصمت
    this.noiseFloor = this.noiseFloor * 0.97 + Math.min(rms, 0.05) * 0.03;

    if (this.speaking && now - this.lastVoiceAt >= this.silenceGapMs) {
      this.speaking = false;
      const durationMs = this.lastVoiceAt - this.burstStart;
      const peak = this.peak;
      this.peak = 0;
      if (durationMs >= this.minDurationMs) return { durationMs, peak };
    }
    return null;
  }

  reset() {
    this.speaking = false;
    this.peak = 0;
  }
}

/** هل تشبه مدة النطقة مدة الذكر المتعلَّمة؟ */
export function matchesProfile(durationMs: number, avgDurationMs: number | null): boolean {
  if (!avgDurationMs) return true;
  const ratio = durationMs / avgDurationMs;
  return ratio >= 0.45 && ratio <= 1.9;
}
