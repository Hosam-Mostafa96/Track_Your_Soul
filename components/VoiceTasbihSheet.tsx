import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, RotateCcw, X, GraduationCap, Check } from 'lucide-react';
import { VoiceBurstDetector, matchesProfile } from '../utils/voiceBurst';

interface Props {
  title: string;
  count: number;
  target?: number;
  onIncrement: () => void;
  onReset: () => void;
  onClose: () => void;
}

const COLORS = [
  { id: 'black', label: 'أسود', body: 'radial-gradient(circle at 35% 30%, #3a3f4a, #14161c 70%)' },
  { id: 'green', label: 'أخضر', body: 'radial-gradient(circle at 35% 30%, #1d6b4f, #0b3527 70%)' },
  { id: 'navy', label: 'كحلي', body: 'radial-gradient(circle at 35% 30%, #2b3a6b, #101a38 70%)' },
  { id: 'amber', label: 'عنبري', body: 'radial-gradient(circle at 35% 30%, #8a5a1e, #3d2708 70%)' },
];

type MicMode = 'idle' | 'listening' | 'teaching';

const VoiceTasbihSheet: React.FC<Props> = ({ title, count, target, onIncrement, onReset, onClose }) => {
  const [colorId, setColorId] = useState(() => localStorage.getItem('awrad_tasbih_color') || 'black');
  const [mode, setMode] = useState<MicMode>('idle');
  const [error, setError] = useState('');
  const [level, setLevel] = useState(0);
  const [teachCount, setTeachCount] = useState(0);
  const [hint, setHint] = useState('');
  const profileKey = `awrad_voice_profile_${title}`;
  const [profile, setProfile] = useState<{ avgDurationMs: number } | null>(() => {
    try { return JSON.parse(localStorage.getItem(profileKey) || 'null'); } catch { return null; }
  });

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const modeRef = useRef<MicMode>('idle');
  const teachSamplesRef = useRef<number[]>([]);
  const incrementRef = useRef(onIncrement);
  incrementRef.current = onIncrement;
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const stopMic = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    modeRef.current = 'idle';
    setMode('idle');
    setLevel(0);
  };

  useEffect(() => () => stopMic(), []);

  const startMic = async (nextMode: Exclude<MicMode, 'idle'>) => {
    setError('');
    setHint('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('المتصفح ده لا يدعم الميكروفون هنا. العد اليدوي شغال عادي بالزر الكبير.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      const detector = new VoiceBurstDetector();
      modeRef.current = nextMode;
      setMode(nextMode);
      if (nextMode === 'teaching') {
        teachSamplesRef.current = [];
        setTeachCount(0);
      }
      const loop = () => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        setLevel(Math.min(1, rms * 6));
        const burst = detector.feed(rms, performance.now());
        if (burst) {
          if (modeRef.current === 'teaching') {
            teachSamplesRef.current.push(burst.durationMs);
            setTeachCount(teachSamplesRef.current.length);
            if (teachSamplesRef.current.length >= 3) {
              const avg = teachSamplesRef.current.reduce((a, b) => a + b, 0) / 3;
              const saved = { avgDurationMs: Math.round(avg) };
              localStorage.setItem(profileKey, JSON.stringify(saved));
              setProfile(saved);
              setHint('اتعلمت مدة ذكرك. اضغط الميكروفون وابدأ، وافصل بوقفة قصيرة بين كل مرة.');
              stopMic();
              return;
            }
          } else if (modeRef.current === 'listening') {
            if (matchesProfile(burst.durationMs, profileRef.current?.avgDurationMs ?? null)) {
              incrementRef.current();
              if (navigator.vibrate) { try { navigator.vibrate(15); } catch {} }
              setHint('');
            } else {
              setHint('سمعتك، بس مدة النطق مختلفة عن ذكرك المتعلَّم فما عدّيتش. جرّب بنفس سرعتك المعتادة.');
            }
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch {
      setError('ما قدرتش أوصل للميكروفون. اسمح بيه من إعدادات المتصفح، أو كمّل بالعد اليدوي بالزر الكبير.');
      stopMic();
    }
  };

  const color = COLORS.find((c) => c.id === colorId) || COLORS[0];
  const listening = mode !== 'idle';

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center" dir="rtl" onClick={onClose}>
      <div
        className="bg-[#faf6ec] w-full max-w-md max-h-[94vh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] p-5 pb-7 shadow-2xl animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-black text-emerald-950 header-font leading-snug">{title}</h3>
            {target ? <p className="text-[11px] font-bold text-slate-500 mt-0.5">الهدف {target} مرة</p> : null}
          </div>
          <button type="button" onClick={onClose} className="p-2 bg-white border border-slate-200 rounded-full text-slate-500 active:scale-90" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* جسم السبحة */}
        <div className="relative mx-auto mt-4 w-[280px] h-[340px] rounded-[46%] shadow-2xl flex flex-col items-center pt-9" style={{ background: color.body }}>
          <div className="bg-[#0d2018] border border-emerald-900 rounded-xl px-5 py-2 shadow-inner">
            <span className="font-mono text-4xl font-black tracking-[0.18em] text-emerald-300 tabular-nums" dir="ltr">
              {String(count).padStart(4, '0')}
            </span>
          </div>
          <p className="mt-2 text-[11px] font-black text-white/70 header-font px-6 text-center leading-snug">{title}</p>

          <button
            type="button"
            onClick={() => { onIncrement(); if (navigator.vibrate) { try { navigator.vibrate(15); } catch {} } }}
            className="mt-4 w-28 h-28 rounded-full bg-gradient-to-br from-white to-slate-200 shadow-[0_10px_24px_rgba(0,0,0,.45)] border border-slate-300 active:scale-90 transition-transform flex items-center justify-center"
            aria-label="عدّ مرة"
          >
            <span className="text-sm font-black text-slate-500 header-font">عدّ</span>
          </button>

          <div className="absolute bottom-6 inset-x-0 flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => { if (window.confirm('تصفير العداد؟')) onReset(); }}
              className="w-11 h-11 rounded-full bg-white/10 border border-white/25 text-white flex items-center justify-center active:scale-90"
              aria-label="تصفير"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => (listening ? stopMic() : startMic('listening'))}
              className={`w-11 h-11 rounded-full border flex items-center justify-center active:scale-90 transition-colors ${listening ? 'bg-rose-500 border-rose-300 text-white animate-pulse' : 'bg-white/10 border-white/25 text-white'}`}
              aria-label={listening ? 'إيقاف العد بالصوت' : 'العد بالصوت'}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* مؤشر مستوى الصوت */}
        {listening && (
          <div className="mt-4 flex items-center gap-2" dir="ltr">
            <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
            <span className="text-[10px] font-black text-emerald-700 header-font" dir="rtl">
              {mode === 'teaching' ? `علّمني: قل الذكر ${teachCount} من 3` : 'بسمعك… قل الذكر وافصل بوقفة'}
            </span>
          </div>
        )}

        {error && <p className="mt-3 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-100 rounded-2xl p-3 leading-relaxed">{error}</p>}
        {hint && <p className="mt-3 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-2xl p-3 leading-relaxed">{hint}</p>}

        <p className="mt-4 text-[11px] font-bold text-slate-500 leading-relaxed">
          العد بالصوت محلي على جهازك: لا يُحفظ أي تسجيل ولا يُرسل صوتك لأي خادم. السبحة تتعرف على نطقك ومدة ذكرك بعد التعليم، ولا تتحقق من الكلمات نفسها، فقل الذكر وافصل بوقفة قصيرة بين كل مرة.
        </p>

        <button
          type="button"
          onClick={() => (mode === 'teaching' ? stopMic() : startMic('teaching'))}
          className="mt-3 w-full flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-black header-font text-sm py-3.5 rounded-2xl shadow active:scale-[.98] transition-all"
        >
          {profile ? <Check className="w-4 h-4" /> : <GraduationCap className="w-4 h-4" />}
          {mode === 'teaching' ? 'إيقاف التعليم' : profile ? 'علّم الميكروفون صوتك من جديد' : 'علّم الميكروفون صوتك'}
        </button>
        <p className="mt-1.5 text-[10px] font-bold text-slate-400 text-center">قل الذكر ثلاث مرات ليتعرف على مدة نطقك، ويُحفظ وصف المدة فقط في متصفحك.</p>

        {/* لون جسم السبحة */}
        <div className="mt-4 flex items-center justify-center gap-3">
          <span className="text-[11px] font-black text-slate-500 header-font">لون السبحة</span>
          {COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => { setColorId(c.id); localStorage.setItem('awrad_tasbih_color', c.id); }}
              className={`w-8 h-8 rounded-full border-2 active:scale-90 transition-transform ${colorId === c.id ? 'border-emerald-500 scale-110' : 'border-white shadow'}`}
              style={{ background: c.body }}
              aria-label={c.label}
              title={c.label}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default VoiceTasbihSheet;
