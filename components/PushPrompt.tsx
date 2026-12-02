import React, { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { getStoredReminders } from '../utils/reminderManager';
import { enablePush, getPushState, isPushSupported } from '../utils/pushManager';

const SEEN_KEY = 'push_prompt_seen';

// دعوة تظهر مرة واحدة فقط على كل جهاز لتفعيل الإشعارات الخارجية (التذكيرات وتنبيه عدم التسجيل)
const PushPrompt: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        if (localStorage.getItem(SEEN_KEY)) return;
        if (!localStorage.getItem('worship_user')) return;
        if (!isPushSupported() || Notification.permission !== 'default') return;
        if ((await getPushState()) !== 'disabled') return;
        if (!cancelled) setVisible(true);
      } catch {}
    }, 8000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);

  const close = () => {
    try { localStorage.setItem(SEEN_KEY, '1'); } catch {}
    setVisible(false);
  };

  const accept = async () => {
    setBusy(true);
    const result = await enablePush(getStoredReminders());
    setBusy(false);
    if (result.ok || result.reason === 'denied') { close(); return; }
    setNote('تعذّر التفعيل الآن. يمكنك تفعيله لاحقًا من مركز الإشعارات.');
    window.setTimeout(close, 3500);
  };

  if (!visible) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[9999] p-4 flex justify-center" dir="rtl">
      <div className="w-full max-w-md bg-white rounded-[2rem] shadow-2xl border border-slate-100 p-5 space-y-3 text-right">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-100 rounded-2xl text-amber-700"><BellRing className="w-6 h-6" /></div>
          <div>
            <h3 className="text-base font-bold text-slate-800">فعّل التنبيهات</h3>
            <p className="text-[11px] font-bold text-slate-400 leading-relaxed">تصلك تذكيرات الأوراد، وتنبيه مسائي لو لم تسجّل شيئًا، حتى والتطبيق مغلق</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={accept} disabled={busy} className="flex-1 py-3 rounded-2xl bg-gradient-to-l from-emerald-600 to-teal-600 text-white font-black text-sm shadow active:scale-95 transition-all disabled:opacity-50">
            {busy ? 'جارٍ التفعيل…' : 'تفعيل'}
          </button>
          <button onClick={close} disabled={busy} className="px-5 py-3 rounded-2xl bg-slate-100 text-slate-600 text-sm font-bold disabled:opacity-50">لاحقًا</button>
        </div>
        {note && <p className="text-[11px] font-bold text-amber-700">{note}</p>}
      </div>
    </div>
  );
};

export default PushPrompt;
