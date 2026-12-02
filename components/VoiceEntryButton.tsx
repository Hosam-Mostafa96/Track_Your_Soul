import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, signInWithGoogle } from '../firebase';

interface Props {
  onApply: (updates: any, transcript: string) => void;
}

type Phase = 'idle' | 'listening' | 'processing';

// Voice entry: records an Arabic description of today's worship via the
// browser's SpeechRecognition, sends the transcript to the serverless
// /api/parse-voice endpoint (Firebase ID token required), and applies the
// extracted updates. The Gemini key never leaves the server.
const VoiceEntryButton: React.FC<Props> = ({ onApply }) => {
  const [phase, setPhase] = useState<Phase>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const recognitionRef = useRef<any>(null);
  // The app's own profile is local; the voice endpoint needs a Firebase (Google) sign-in.
  const [signedIn, setSignedIn] = useState<boolean>(!!auth.currentUser);

  useEffect(() => onAuthStateChanged(auth, (u) => setSignedIn(!!u)), []);

  // Sign-in opens a popup, which must start from a tap. After it succeeds the
  // user taps again to record (speech recognition also needs its own tap).
  const handleMainClick = async () => {
    if (phase === 'listening') {
      stopListening();
      return;
    }
    if (!auth.currentUser) {
      setError('');
      try {
        await signInWithGoogle();
      } catch {
        setError('تعذر تسجيل الدخول بجوجل. حاول مرة أخرى.');
      }
      return;
    }
    startListening();
  };

  const supported = typeof window !== 'undefined' &&
    ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const stopListening = () => {
    try { recognitionRef.current?.stop(); } catch { /* noop */ }
  };

  const startListening = () => {
    setError('');
    setTranscript('');
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const rec = new SR();
    recognitionRef.current = rec;
    rec.lang = 'ar-EG';
    rec.interimResults = true;
    rec.continuous = false;

    let finalText = '';
    rec.onresult = (e: any) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      finalText = text;
      setTranscript(text);
    };
    rec.onerror = (e: any) => {
      setPhase('idle');
      setError(e?.error === 'not-allowed' ? 'اسمح باستخدام الميكروفون من إعدادات المتصفح.' : 'تعذر التعرف على الصوت. حاول مرة أخرى.');
    };
    rec.onend = async () => {
      if (!finalText.trim()) {
        setPhase('idle');
        return;
      }
      setPhase('processing');
      try {
        const user = auth.currentUser;
        if (!user) {
          setError('سجل الدخول بجوجل أولاً لاستخدام الإدخال الصوتي، ثم اضغط على الزر وتحدث.');
          setPhase('idle');
          return;
        }
        const token = await user.getIdToken();
        const res = await fetch('/api/parse-voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ transcript: finalText }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || 'تعذر تحليل العبارة. حاول مرة أخرى.');
        } else if (data?.updates && Object.keys(data.updates).length > 0) {
          onApply(data.updates, finalText);
          setTranscript('');
        } else {
          setError('لم يتم التعرف على أي عبادة في العبارة.');
        }
      } catch {
        setError('تعذر الاتصال بالخادم. تحقق من الإنترنت.');
      }
      setPhase('idle');
    };

    setPhase('listening');
    rec.start();
  };

  if (!supported) return null;

  return (
    <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100">
      <div className="flex items-center gap-3">
        <button
          onClick={handleMainClick}
          disabled={phase === 'processing'}
          className={`flex items-center justify-center w-12 h-12 rounded-2xl transition-all ${
            phase === 'listening'
              ? 'bg-red-500 text-white animate-pulse'
              : phase === 'processing'
                ? 'bg-slate-100 text-slate-400'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
          title={phase === 'listening' ? 'إيقاف الاستماع' : 'سجل عباداتك بالصوت'}
        >
          {phase === 'processing' ? <Loader2 className="w-5 h-5 animate-spin" /> : phase === 'listening' ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>
        <div className="flex-1">
          <p className="text-xs font-bold text-slate-700 header-font">تسجيل العبادات بالصوت</p>
          <p className="text-[11px] text-slate-400 font-bold">
            {phase === 'listening'
              ? 'تحدث الآن… مثال: صليت الفجر جماعة وقرأت ربعين'
              : phase === 'processing'
                ? 'جاري تحليل العبارة…'
                : signedIn
                  ? 'اضغط وتحدث عن عباداتك اليوم ليتم تسجيلها تلقائياً'
                  : 'اضغط لتسجيل الدخول بجوجل (مرة واحدة) ثم اضغط مرة أخرى وتحدث'}
          </p>
        </div>
      </div>
      {transcript && phase !== 'idle' && (
        <p className="mt-3 text-[11px] text-slate-500 bg-slate-50 rounded-xl p-2 leading-relaxed">{transcript}</p>
      )}
      {error && <p className="mt-3 text-[11px] font-bold text-red-500">{error}</p>}
    </div>
  );
};

export default VoiceEntryButton;

