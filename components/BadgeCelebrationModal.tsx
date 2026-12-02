import React, { useEffect } from 'react';
import { Trophy, Target, X } from 'lucide-react';
import confetti from 'canvas-confetti';
import { BadgeDefinition } from '../utils/badges';
import { DailyBadgeInfo } from '../utils/dailyBadges';

interface BadgeCelebrationModalProps {
  badge?: BadgeDefinition | null;
  dailyBadge?: DailyBadgeInfo | null;
  isTarget?: boolean;
  targetScore?: number;
  onClose: () => void;
}

const TIER_GRADIENTS: Record<BadgeDefinition['tier'], string> = {
  bronze: 'from-amber-500 to-amber-700',
  silver: 'from-slate-300 to-slate-500',
  gold: 'from-yellow-400 to-amber-600',
  emerald: 'from-emerald-400 to-emerald-600',
  amber: 'from-orange-400 to-amber-600',
  royal: 'from-purple-500 to-indigo-700'
};

const fireCelebrationConfetti = () => {
  const colors = ['#10b981', '#f59e0b', '#3b82f6', '#ec4899', '#fbbf24'];
  confetti({ particleCount: 130, spread: 85, origin: { y: 0.6 }, colors, zIndex: 9999 });
  window.setTimeout(() => {
    confetti({ particleCount: 80, angle: 60, spread: 60, origin: { x: 0.1, y: 0.7 }, colors: ['#10b981', '#f59e0b', '#fbbf24'], zIndex: 9999 });
    confetti({ particleCount: 80, angle: 120, spread: 60, origin: { x: 0.9, y: 0.7 }, colors: ['#10b981', '#f59e0b', '#fbbf24'], zIndex: 9999 });
  }, 250);
  window.setTimeout(() => {
    confetti({ particleCount: 60, spread: 100, origin: { y: 0.4 }, colors, zIndex: 9999 });
  }, 550);
};

// احتفال فوري يظهر مكان المستخدم (صفحة التسجيل) عند فتح وسام جديد أو بلوغ الهدف اليومي
const BadgeCelebrationModal: React.FC<BadgeCelebrationModalProps> = ({ badge, dailyBadge, isTarget = false, targetScore, onClose }) => {
  useEffect(() => {
    fireCelebrationConfetti();
  }, []);

  if (!isTarget && !badge && !dailyBadge) return null;

  const tierGradient = badge ? TIER_GRADIENTS[badge.tier] : dailyBadge ? dailyBadge.color : 'from-emerald-400 to-emerald-600';

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-[9990] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
    >
      <div className="relative bg-white rounded-[2rem] max-w-sm w-full p-6 text-center space-y-4 shadow-2xl border border-slate-100">
        <button
          onClick={onClose}
          aria-label="إغلاق"
          className="absolute top-4 left-4 p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className={`mx-auto w-20 h-20 rounded-full bg-gradient-to-br ${tierGradient} flex items-center justify-center shadow-lg`}>
          {isTarget ? <Target className="w-10 h-10 text-white" /> : <Trophy className="w-10 h-10 text-white" />}
        </div>

        {isTarget ? (
          <div className="space-y-1.5">
            <h2 className="text-xl font-black text-slate-800 header-font">ما شاء الله! 🎯</h2>
            <p className="text-base font-black text-emerald-700 header-font">وصلت لهدفك اليومي</p>
            {targetScore ? (
              <p className="text-[11px] font-bold text-slate-500">أتممت {targetScore.toLocaleString('en-US')} نقطة مستهدفة — تقبل الله منك وجعلها في ميزان حسناتك</p>
            ) : null}
          </div>
        ) : dailyBadge ? (
          <div className="space-y-1.5">
            <h2 className="text-xl font-black text-slate-800 header-font">ما شاء الله! تفعّل وسام اليوم 🎉</h2>
            <p className="text-base font-black text-emerald-700 header-font">{dailyBadge.title}</p>
            <p className="text-[11px] font-bold text-slate-500 leading-relaxed">{dailyBadge.desc}</p>
          </div>
        ) : badge ? (
          <>
            <div className="space-y-1.5">
              <h2 className="text-xl font-black text-slate-800 header-font">ما شاء الله! وسام جديد 🎉</h2>
              <p className="text-base font-black text-emerald-700 header-font">{badge.title}</p>
              <p className="text-[11px] font-bold text-slate-500">{badge.subtitle}</p>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl p-3.5 space-y-1.5">
              <p className="text-xs font-bold text-slate-600 leading-relaxed">{badge.hadith}</p>
              <p className="text-[10px] font-bold text-emerald-600">{badge.hadithSource}</p>
            </div>
            <p className="text-[11px] font-bold text-slate-400 leading-relaxed">{badge.description}</p>
          </>
        ) : null}

        <button
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-gradient-to-l from-emerald-600 to-teal-600 text-white font-black header-font text-sm shadow active:scale-95 transition-all"
        >
          الحمد لله 🤲 تقبل الله منا ومنك
        </button>
      </div>
    </div>
  );
};

export default BadgeCelebrationModal;
