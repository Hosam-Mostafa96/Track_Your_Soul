import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react';
import { PAGE_GUIDES, QUICK_START } from './GuidePagesTour';

export const WELCOME_PENDING_KEY = 'welcome_tour_pending';

export function isWelcomePending(): boolean {
  try { return localStorage.getItem(WELCOME_PENDING_KEY) === '1'; } catch { return false; }
}
export function markWelcomePending(): void {
  try { localStorage.setItem(WELCOME_PENDING_KEY, '1'); } catch { /* ignore */ }
}
export function clearWelcomePending(): void {
  try { localStorage.removeItem(WELCOME_PENDING_KEY); } catch { /* ignore */ }
}

const CORE_PAGES = ['تسجيل', 'المهام', 'الأذكار', 'القرآن'];

interface WelcomeTourProps {
  userName?: string;
  onClose: () => void;
  onOpenGuide: () => void;
}

// بطاقة ترحيب للمستخدم الجديد: تشرح الفكرة وأهم الصفحات وأين يجد الدليل الكامل (المصباح)
const WelcomeTour: React.FC<WelcomeTourProps> = ({ userName, onClose, onOpenGuide }) => {
  const [step, setStep] = useState(0);
  const corePages = PAGE_GUIDES.filter(p => CORE_PAGES.includes(p.name));

  const slides: { key: string; body: React.ReactNode }[] = [
    {
      key: 'intro',
      body: (
        <div className="space-y-3 text-center">
          <img src="/assets/awrad-logo.png" alt="شعار أوراد" className="w-20 h-20 rounded-[1.5rem] mx-auto shadow-lg object-cover" />
          <h2 className="text-xl font-black header-font text-slate-800">أهلاً بك{userName ? ` يا ${userName}` : ''} في «أوراد»</h2>
          <p className="text-xs text-slate-600 font-bold leading-relaxed">
            ميزانك الروحي اليومي: تسجّل عباداتك وأورادك، فتُحسب نقاطك ويتبيّن لك تقدمك يوماً بعد يوم. اليوم الشرعي يبدأ من أذان المغرب.
          </p>
          <p className="text-[11px] text-slate-500 font-bold">جولة قصيرة من ٤ خطوات تعرّفك بالتطبيق.</p>
        </div>
      ),
    },
    {
      key: 'start',
      body: (
        <div className="space-y-3">
          <h3 className="font-black header-font text-slate-800 text-base">🚀 ابدأ من هنا</h3>
          <ol className="space-y-2 text-xs text-slate-600 font-bold leading-relaxed list-decimal pr-5">
            {QUICK_START.slice(1).map((s, i) => <li key={i}>{s}</li>)}
          </ol>
        </div>
      ),
    },
    {
      key: 'pages',
      body: (
        <div className="space-y-3">
          <h3 className="font-black header-font text-slate-800 text-base">🧭 أهم الصفحات</h3>
          <p className="text-[11px] text-slate-500 font-bold">كلها في الشريط السفلي، ويمكنك تحريكه لرؤية الباقي.</p>
          <ul className="space-y-2">
            {corePages.map(p => (
              <li key={p.name} className="flex items-start gap-2.5 bg-slate-50 rounded-2xl p-3 border border-slate-100">
                <span className="text-xl">{p.emoji}</span>
                <div>
                  <div className="text-xs font-black text-slate-800 header-font">{p.name}</div>
                  <div className="text-[11px] text-slate-600 font-medium leading-relaxed">{p.what}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      key: 'help',
      body: (
        <div className="space-y-3 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto"><Lightbulb className="w-7 h-7" /></div>
          <h3 className="font-black header-font text-slate-800 text-base">الدليل الكامل في المصباح</h3>
          <p className="text-xs text-slate-600 font-bold leading-relaxed">
            أيقونة المصباح 💡 أعلى الصفحة تفتح شرحاً لكل صفحة في التطبيق. وأيقونة الجرس 🔔 فيها تذكيراتك وسجل كل جديد يُضاف للتطبيق.
          </p>
        </div>
      ),
    },
  ];

  const last = step === slides.length - 1;

  return createPortal(
    <div
      className="fixed inset-0 z-[10001] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-in fade-in"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="جولة ترحيبية"
    >
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4">
          <div className="flex gap-1.5" aria-hidden="true">
            {slides.map((s, i) => (
              <span key={s.key} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-emerald-600' : 'w-1.5 bg-slate-200'}`} />
            ))}
          </div>
          <button onClick={onClose} aria-label="تخطي" className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100"><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto flex-1">{slides[step].body}</div>
        <div className="px-5 pb-5 pt-2 flex flex-col gap-2">
          <div className="flex gap-2">
            {step > 0 && (
              <button onClick={() => setStep(step - 1)} className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-600 text-xs font-black header-font flex items-center gap-1">
                <ChevronRight className="w-4 h-4" /> السابق
              </button>
            )}
            {last ? (
              <button onClick={onClose} className="flex-1 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-black header-font">ابدأ الآن</button>
            ) : (
              <button onClick={() => setStep(step + 1)} className="flex-1 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-black header-font flex items-center justify-center gap-1">
                التالي <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>
          {last && (
            <button onClick={onOpenGuide} className="py-2.5 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 text-xs font-black header-font">افتح الدليل الكامل</button>
          )}
          {!last && <button onClick={onClose} className="text-[11px] text-slate-400 font-bold py-1">تخطي الجولة</button>}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default WelcomeTour;
