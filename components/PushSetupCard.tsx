import React, { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { ScheduledReminder } from '../types';
import { getNudgeEnabled, setNudgeEnabled, syncPushActivity } from '../utils/pushActivity';
import { PushState, getPushState, enablePush, disablePush, syncPushReminders } from '../utils/pushManager';

interface PushSetupCardProps {
  reminders: ScheduledReminder[];
}

// بطاقة تفعيل التذكيرات خارج التطبيق (Web Push) — تعمل حتى والتطبيق مغلق
const PushSetupCard: React.FC<PushSetupCardProps> = ({ reminders }) => {
  const [state, setState] = useState<PushState>('disabled');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [nudge, setNudge] = useState(getNudgeEnabled());

  const toggleNudge = () => {
    const next = !nudge;
    setNudge(next);
    setNudgeEnabled(next);
    syncPushActivity(true);
  };

  useEffect(() => { getPushState().then(setState); }, []);

  useEffect(() => {
    if (state === 'enabled') syncPushReminders(reminders);
  }, [reminders, state]);

  const handleEnable = async () => {
    setBusy(true);
    setNote('');
    const result = await enablePush(reminders);
    if (result.ok) {
      setState('enabled');
    } else if (result.reason === 'denied') {
      setState('denied');
    } else if (result.reason === 'unsupported') {
      setNote('متصفحك لا يدعم الإشعارات الخارجية. على الآيفون ثبّت التطبيق على الشاشة الرئيسية أولًا (iOS 16.4 أو أحدث).');
    } else if (result.reason === 'not_configured') {
      setNote('خدمة الإشعارات الخارجية غير مفعّلة على الخادم بعد.');
    } else {
      setNote('تعذّر التفعيل الآن، حاول مرة أخرى بعد قليل.');
    }
    setBusy(false);
  };

  const handleDisable = async () => {
    setBusy(true);
    await disablePush();
    setState('disabled');
    setBusy(false);
  };

  return (
    <div className="bg-white rounded-[2rem] p-5 shadow-sm border border-slate-100 text-right space-y-3" dir="rtl">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-amber-100 rounded-2xl text-amber-700"><BellRing className="w-6 h-6" /></div>
        <div>
          <h3 className="text-base font-bold text-slate-800 header-font">التذكيرات والتطبيق مغلق</h3>
          <p className="text-[11px] font-bold text-slate-400">إشعارات تصلك على الهاتف في مواعيدها حتى لو لم تفتح التطبيق</p>
        </div>
      </div>
      {state === 'enabled' ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-black text-emerald-700">مفعّلة على هذا الجهاز ✅</span>
          <button onClick={handleDisable} disabled={busy} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold disabled:opacity-50">إيقاف</button>
        </div>
      ) : state === 'denied' ? (
        <p className="text-xs font-bold text-rose-600 leading-relaxed">الإشعارات محظورة لهذا الموقع. افتح إعدادات المتصفح أو التطبيق، اسمح بالإشعارات، ثم ارجع هنا.</p>
      ) : state === 'unsupported' ? (
        <p className="text-xs font-bold text-slate-500 leading-relaxed">هذا الجهاز أو المتصفح لا يدعم الإشعارات الخارجية. على الآيفون ثبّت التطبيق على الشاشة الرئيسية (iOS 16.4 أو أحدث).</p>
      ) : (
        <button onClick={handleEnable} disabled={busy} className="w-full py-3 rounded-2xl bg-gradient-to-l from-emerald-600 to-teal-600 text-white font-black header-font text-sm shadow active:scale-95 transition-all disabled:opacity-50">
          {busy ? 'جارٍ التفعيل…' : 'تفعيل إشعارات التذكير'}
        </button>
      )}
      {state === 'enabled' && (
        <label className="flex items-center justify-between gap-3 bg-slate-50 rounded-2xl px-4 py-3 cursor-pointer">
          <span className="text-xs font-bold text-slate-700 leading-relaxed">نبّهني الساعة 9 مساءً إن لم أسجّل شيئًا اليوم</span>
          <input type="checkbox" checked={nudge} onChange={toggleNudge} className="w-5 h-5 accent-emerald-600" />
        </label>
      )}
      {note && <p className="text-[11px] font-bold text-amber-700 leading-relaxed">{note}</p>}
    </div>
  );
};

export default PushSetupCard;
