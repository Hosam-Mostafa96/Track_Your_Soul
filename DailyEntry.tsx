
import React, { useState, useEffect } from 'react';
import { 
  Star, Users, Clock, Book, GraduationCap, Plus, Minus, Heart, ShieldAlert,
  Moon, Sun, Zap, Coffee, ScrollText, Sparkle, MessageSquare, 
  MapPin, CheckCircle2, Droplets, Flame, Tags, ToggleRight, ToggleLeft,
  ChevronRight, ChevronLeft, ChevronDown, FileText, Check, BookOpen, Trash2, X, PlusCircle,
  MessageCircle, Hash, BookMarked, Headphones
} from 'lucide-react';
import { DailyLog, PrayerName, TranquilityLevel, CustomSunnah, AppWeights } from './types';
import VoiceEntryButton from './components/VoiceEntryButton';
import { mergeVoiceUpdates } from './utils/voiceEntry';
import { SURROUNDING_SUNNAH_LIST, DEFAULT_WEIGHTS } from './constants';
import { format, addDays } from 'date-fns';
import { arSA as ar } from 'date-fns/locale';
import { SleepHoursEntry } from './components/SleepHoursEntry';
import { SinsAccountability } from './components/SinsAccountability';
import { getIslamicDateString, getIslamicDayInfo } from './utils/prayerTimes';
import DayCircle, { DayStation } from './components/DayCircle';
import VoiceTasbihSheet from './components/VoiceTasbihSheet';

export const ISLAMIC_PRAYERS_ORDER: PrayerName[] = [
  PrayerName.MAGHRIB,
  PrayerName.ISHA,
  PrayerName.FAJR,
  PrayerName.DHUHR,
  PrayerName.ASR
];

interface DailyEntryProps {
  log: DailyLog;
  onUpdate: (log: DailyLog, label?: string, type?: string) => void;
  weights: AppWeights;
  onUpdateWeights: (weights: AppWeights) => void;
  currentDate: string;
  onDateChange: (date: string) => void;
  onSwitchTab?: (tab: any) => void;
}

const PRAYER_SUNNAHS: Record<string, {id: string, label: string}[]> = {
  [PrayerName.MAGHRIB]: [{id: 'maghrib_post', label: 'سنة المغرب (ركعتان بعدية)'}],
  [PrayerName.ISHA]: [{id: 'isha_post', label: 'سنة العشاء (ركعتان بعدية)'}],
  [PrayerName.FAJR]: [{id: 'fajr_pre', label: 'سنة الفجر (ركعتان قبلية)'}],
  [PrayerName.DHUHR]: [
    {id: 'dhuhr_pre', label: 'سنة الظهر (4 ركعات قبلية)'},
    {id: 'dhuhr_post', label: 'سنة الظهر (ركعتان بعدية)'}
  ],
  [PrayerName.ASR]: [{id: 'asr_pre', label: 'سنة العصر (4 ركعات قبلية)'}]
};

const DEFAULT_DHIKR_LIST = [
  { id: 'salawat', label: 'الصلاة على النبي' },
  { id: 'hawqalah', label: 'الحوقلة' },
  { id: 'tahlil', label: 'لا إله إلا الله' },
  { id: 'baqiyat', label: 'الباقيات الصالحات' },
  { id: 'istighfar', label: 'الاستغفار' }
];

const DailyEntry: React.FC<DailyEntryProps> = ({ log, onUpdate, weights, onUpdateWeights, currentDate, onDateChange, onSwitchTab }) => {
  const [activePrayer, setActivePrayer] = useState<PrayerName>(PrayerName.MAGHRIB);
  const [isSunnahListOpen, setIsSunnahListOpen] = useState(false);
  
  // States for adding custom items
  const [isAddingSunnah, setIsAddingSunnah] = useState(false);
  const [newSunnahName, setNewSunnahName] = useState('');
  const [newSunnahPoints, setNewSunnahPoints] = useState('50');

  const [isAddingDhikr, setIsAddingDhikr] = useState(false);
  const [newDhikrName, setNewDhikrName] = useState('');
  const [customDhikrs, setCustomDhikrs] = useState<{id: string, label: string, key: string}[]>([]);
  const [tasbih, setTasbih] = useState<{ label: string; field: string } | null>(null);

  //ورد الدعاء
  const [isAddingDua, setIsAddingDua] = useState(false);
  const [newDuaText, setNewDuaText] = useState('');
  const [myDuas, setMyDuas] = useState<{id: string, text: string}[]>([]);

  useEffect(() => {
    const savedDhikrs = localStorage.getItem('worship_custom_dhikrs');
    if (savedDhikrs) setCustomDhikrs(JSON.parse(savedDhikrs));

    const savedDuas = localStorage.getItem('worship_my_duas');
    if (savedDuas) setMyDuas(JSON.parse(savedDuas));
  }, []);

  const updateSection = (section: keyof DailyLog, data: any, label?: string, type?: string) => {
    const existing = (log[section] as any) || {};
    onUpdate({ ...log, [section]: { ...existing, ...data } }, label, type);
  };

  const applyVoiceUpdates = (updates: any) => {
    onUpdate(mergeVoiceUpdates(log, updates), 'سجل عباداته بالصوت');
  };

  // الضغط على محطة في دائرة اليوم يفتح تسجيلها التفصيلي الحالي أسفل الصفحة
  const openStation = (station: DayStation) => {
    if (station.prayer) setActivePrayer(station.prayer);
    if (station.id.startsWith('rawatib-') || station.id.startsWith('sunnah-')) setIsSunnahListOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById(station.targetId);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const prev = el.style.boxShadow;
      el.style.boxShadow = '0 0 0 3px rgba(217,164,65,.85)';
      setTimeout(() => { el.style.boxShadow = prev; }, 2200);
    });
  };

  const updatePrayer = (name: PrayerName, data: any, label?: string) => {
    const existing = log.prayers?.[name] || {
      performed: false,
      inCongregation: false,
      tranquility: TranquilityLevel.MINIMUM,
      internalSunnahPackage: 'excellent',
      surroundingSunnahIds: []
    };
    onUpdate({ 
      ...log, 
      prayers: { 
        ...log.prayers, 
        [name]: { 
          ...existing, 
          tranquility: existing.tranquility ?? TranquilityLevel.MINIMUM,
          surroundingSunnahIds: existing.surroundingSunnahIds || [],
          ...data 
        } 
      } 
    }, label, 'prayer');
  };

  const toggleSunnahInPrayer = (prayerName: PrayerName, sunnahId: string, sunnahLabel: string) => {
    const current = log.prayers?.[prayerName]?.surroundingSunnahIds || [];
    const isAdding = !current.includes(sunnahId);
    const newIds = isAdding ? [...current, sunnahId] : current.filter(id => id !== sunnahId);
    updatePrayer(prayerName, { surroundingSunnahIds: newIds }, isAdding ? `أتمَّ ${sunnahLabel}` : undefined);
  };

  const handleAddCustomSunnah = () => {
    if (!newSunnahName.trim()) return;
    const newSunnah: CustomSunnah = {
      id: 'custom_' + Date.now(),
      name: newSunnahName.trim(),
      points: parseInt(newSunnahPoints) || 50
    };
    const updatedWeights = {
      ...weights,
      customSunnahs: [...(weights.customSunnahs || []), newSunnah]
    };
    onUpdateWeights(updatedWeights);
    localStorage.setItem('worship_weights', JSON.stringify(updatedWeights));
    setNewSunnahName('');
    setIsAddingSunnah(false);
  };

  const handleRemoveCustomSunnah = (id: string) => {
    const updatedWeights = {
      ...weights,
      customSunnahs: (weights.customSunnahs || []).filter(s => s.id !== id)
    };
    onUpdateWeights(updatedWeights);
    localStorage.setItem('worship_weights', JSON.stringify(updatedWeights));
    if (log.customSunnahIds.includes(id)) {
      onUpdate({ ...log, customSunnahIds: log.customSunnahIds.filter(cid => cid !== id) });
    }
  };

  const handleAddCustomDhikr = () => {
    if (!newDhikrName.trim()) return;
    const key = 'c_' + Date.now();
    const newList = [...customDhikrs, { id: key, label: newDhikrName.trim(), key }];
    setCustomDhikrs(newList);
    localStorage.setItem('worship_custom_dhikrs', JSON.stringify(newList));
    setNewDhikrName('');
    setIsAddingDhikr(false);
  };

  const handleRemoveCustomDhikr = (id: string) => {
    const newList = customDhikrs.filter(d => d.id !== id);
    setCustomDhikrs(newList);
    localStorage.setItem('worship_custom_dhikrs', JSON.stringify(newList));
  };

  const handleAddDua = () => {
    if (!newDuaText.trim()) return;
    const newDua = { id: 'dua_' + Date.now(), text: newDuaText.trim() };
    const newList = [...myDuas, newDua];
    setMyDuas(newList);
    localStorage.setItem('worship_my_duas', JSON.stringify(newList));
    setNewDuaText('');
    setIsAddingDua(false);
  };

  const handleRemoveDua = (id: string) => {
    const newList = myDuas.filter(d => d.id !== id);
    setMyDuas(newList);
    localStorage.setItem('worship_my_duas', JSON.stringify(newList));
    if (log.duaIdsCompleted?.includes(id)) {
      onUpdate({ ...log, duaIdsCompleted: log.duaIdsCompleted.filter(did => did !== id) });
    }
  };

  const toggleDuaSelection = (id: string) => {
    const current = log.duaIdsCompleted || [];
    const isAdding = !current.includes(id);
    const newIds = isAdding ? [...current, id] : current.filter(did => did !== id);
    onUpdate({ ...log, duaIdsCompleted: newIds }, isAdding ? 'ابتهل بالدعاء' : undefined, 'dua');
  };

  const toggleCustomSunnahSelection = (id: string, name: string) => {
    const isAdding = !log.customSunnahIds.includes(id);
    const newIds = isAdding ? [...log.customSunnahIds, id] : log.customSunnahIds.filter(cid => cid !== id);
    onUpdate({ ...log, customSunnahIds: newIds }, isAdding ? `أتم عمل مخصص: ${name}` : undefined, 'sunnah');
  };

  const counterItem = (label: string, field: string, icon: any, onRemove?: () => void) => (
    <div key={field} className="flex items-center justify-between bg-slate-50 p-3 rounded-2xl border border-transparent hover:border-slate-200 transition-all">
      <div className="flex items-center gap-2 flex-1">
        <span className="text-emerald-600">{icon}</span>
        <div className="flex flex-col">
          <button type="button" onClick={() => setTasbih({ label, field })} className="text-xs font-bold text-slate-700 header-font truncate text-right active:text-emerald-700" title="افتح السبحة الصوتية">{label}</button>
          {onRemove && <button onClick={onRemove} className="text-[8px] text-rose-400 font-bold hover:text-rose-600 text-right">حذف الذكر</button>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button 
          onClick={() => updateSection('athkar', { counters: { ...log.athkar.counters, [field]: Math.max(0, (log.athkar.counters[field] || 0) - 10) } })} 
          className="p-2 bg-white border border-slate-200 rounded-xl shadow-sm active:scale-90 transition-all"
        >
          <Minus className="w-4 h-4 text-slate-500" />
        </button>
        <button type="button" onClick={() => setTasbih({ label, field })} title="افتح السبحة الصوتية" className="bg-emerald-100/50 border border-emerald-200/50 rounded-xl px-3 py-1 min-w-[3.5rem] flex items-center justify-center active:scale-95 transition-transform">
          <span className="text-lg font-black text-emerald-800 header-font tabular-nums">{log.athkar.counters[field] || 0}</span>
        </button>
        <button 
          onClick={() => updateSection('athkar', { counters: { ...log.athkar.counters, [field]: (log.athkar.counters[field] || 0) + 10 } }, `عطّر لسانه بـ ${label}`, 'athkar')} 
          className="p-2 bg-white border border-slate-200 rounded-xl shadow-sm active:scale-90 transition-all"
        >
          <Plus className="w-4 h-4 text-slate-500" />
        </button>
      </div>
    </div>
  );

  const isPerformed = log.prayers?.[activePrayer]?.performed || false;

  // نقاط كل سنة كما تُحسب فعلياً في utils/scoring.ts (نفس الأوزان، بلا أي تغيير في الاحتساب)
  const getSunnahPoints = (id: string) => {
    const surroundingMap = weights?.surroundingSunnahs || DEFAULT_WEIGHTS.surroundingSunnahs || {};
    const rawatibFallback = Number(weights?.sunnahRawatib) || DEFAULT_WEIGHTS.sunnahRawatib || 50;
    const value = surroundingMap[id] !== undefined ? Number(surroundingMap[id]) : rawatibFallback;
    return isNaN(value) ? 0 : value;
  };

  const activeSunnahIds = log.prayers?.[activePrayer]?.surroundingSunnahIds || [];
  const prayerSunnahGroups: { title: string; items: { id: string; label: string; points: number }[] }[] = [
    {
      title: 'من الوضوء إلى ختم الصلاة',
      items: SURROUNDING_SUNNAH_LIST.map((s) => ({ id: s.id, label: s.label, points: getSunnahPoints(s.id) })),
    },
    {
      title: `السنن الرواتب لصلاة ${activePrayer}`,
      items: (PRAYER_SUNNAHS[activePrayer] || []).map((s) => ({ id: s.id, label: s.label, points: getSunnahPoints(s.id) })),
    },
  ].filter((group) => group.items.length > 0);
  const allPrayerSunnahs = prayerSunnahGroups.flatMap((group) => group.items);
  const selectedSunnahs = allPrayerSunnahs.filter((s) => activeSunnahIds.includes(s.id));
  const selectedSunnahsPoints = selectedSunnahs.reduce((sum, s) => sum + s.points, 0);

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-500 text-right" dir="rtl">
      {/* 0. Date Switcher */}
      <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-100 flex items-center justify-between gap-4">
        <button onClick={() => onDateChange(format(addDays(new Date(currentDate.replace(/-/g, '/')), -1), 'yyyy-MM-dd'))} className="p-2 hover:bg-slate-50 rounded-xl text-slate-400"><ChevronRight className="w-5 h-5" /></button>
        <div className="text-center">
          <span className="text-sm font-bold text-emerald-700 header-font bg-emerald-50 px-4 py-1.5 rounded-xl border border-emerald-100 inline-flex items-center gap-2">
            {currentDate === getIslamicDateString() && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            )}
            {format(new Date(currentDate.replace(/-/g, '/')), 'dd MMMM yyyy', { locale: ar })}
            {currentDate === getIslamicDateString() && (
              <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-lg font-bold">اليوم الشرعي</span>
            )}
          </span>
        </div>
        <button onClick={() => onDateChange(format(addDays(new Date(currentDate.replace(/-/g, '/')), 1), 'yyyy-MM-dd'))} disabled={currentDate === getIslamicDateString()} className="p-2 rounded-xl text-slate-400 disabled:opacity-20" title="لا يمكن تسجيل عبادات ليوم قادم لم يحن موعده الشرعي"><ChevronLeft className="w-5 h-5" /></button>
      </div>

      {/* مدارج اليوم: دائرة اليوم الكاملة */}
      <DayCircle
        log={log}
        weights={weights}
        currentDate={currentDate}
        customDhikrs={customDhikrs}
        myDuas={myDuas}
        onOpenStation={openStation}
      />

      {/* تسجيل العبادات بالصوت */}
      <VoiceEntryButton onApply={applyVoiceUpdates} />

      {/* 1. الصلوات والفرائض */}
      <div id="entry-prayers" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 scroll-mt-24 transition-shadow">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2"><Star className="w-5 h-5 text-emerald-500" /><h3 className="font-bold text-slate-800 header-font text-lg">الصلوات الخمس</h3></div>
          <button onClick={() => updatePrayer(activePrayer, { performed: !isPerformed }, !isPerformed ? `أدى صلاة ${activePrayer}` : undefined)} className={`flex items-center gap-2 px-4 py-2 rounded-2xl transition-all font-bold text-xs ${isPerformed ? 'bg-emerald-600 text-white shadow-lg' : 'bg-slate-100 text-slate-400'}`}>{isPerformed ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}{isPerformed ? 'تمت الصلاة' : 'تفعيل'}</button>
        </div>

        {/* توضيح الترتيب الشرعي للصلوات */}
        <div className="flex items-center justify-between px-1 mb-4 text-[11px] font-bold text-slate-500">
          <span className="inline-flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-100">
            <span>🌙</span>
            <span>بداية اليوم مع أذان المغرب</span>
          </span>
          <span className="text-[10px] text-slate-400 font-bold">المغرب ← العشاء ← الفجر ← الظهر ← العصر</span>
        </div>

        <div className="flex justify-between gap-1 mb-8 bg-slate-50 p-1.5 rounded-2xl">
          {ISLAMIC_PRAYERS_ORDER.map((p) => (
            <button key={p} onClick={() => setActivePrayer(p)} className={`flex-1 py-3 rounded-xl transition-all flex flex-col items-center gap-1 ${activePrayer === p ? 'bg-white shadow-md text-emerald-600' : 'text-slate-400'}`}>
              <span className="text-[10px] font-bold header-font">{p}</span>
              {log.prayers?.[p]?.performed && <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></div>}
            </button>
          ))}
        </div>
        <div className={`space-y-6 ${isPerformed ? '' : 'opacity-40 grayscale pointer-events-none'}`}>
          <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3"><Users className={`w-5 h-5 ${log.prayers?.[activePrayer]?.inCongregation ? 'text-emerald-600' : 'text-slate-300'}`} /><h4 className="font-bold text-slate-800 text-sm">صلاة الجماعة</h4></div>
              <button onClick={() => updatePrayer(activePrayer, { inCongregation: !log.prayers?.[activePrayer]?.inCongregation, congregationPlace: log.prayers?.[activePrayer]?.congregationPlace || 'mosque' }, !log.prayers?.[activePrayer]?.inCongregation ? `صلى ${activePrayer} جماعة` : undefined)} className={`w-12 h-6 rounded-full relative transition-all ${log.prayers?.[activePrayer]?.inCongregation ? 'bg-emerald-500' : 'bg-slate-300'}`}><div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${log.prayers?.[activePrayer]?.inCongregation ? 'left-1' : 'left-7'}`}></div></button>
            </div>
            {log.prayers?.[activePrayer]?.inCongregation && (
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => updatePrayer(activePrayer, { congregationPlace: 'mosque' }, `صلى ${activePrayer} جماعة في المسجد`)} className={`p-3 rounded-xl border text-[11px] font-bold transition-all ${(log.prayers?.[activePrayer]?.congregationPlace || 'mosque') === 'mosque' ? 'bg-emerald-600 text-white border-emerald-600 shadow-md' : 'bg-white text-slate-500 border-slate-100'}`}>
                  في المسجد · +{(Number(weights?.fardCongregation) || DEFAULT_WEIGHTS.fardCongregation).toLocaleString('ar-EG')}
                </button>
                <button onClick={() => updatePrayer(activePrayer, { congregationPlace: 'other' }, `صلى ${activePrayer} جماعة في مكان آخر`)} className={`p-3 rounded-xl border text-[11px] font-bold transition-all ${log.prayers?.[activePrayer]?.congregationPlace === 'other' ? 'bg-emerald-600 text-white border-emerald-600 shadow-md' : 'bg-white text-slate-500 border-slate-100'}`}>
                  في مكان آخر · +{(Number(weights?.fardCongregationOther) || (DEFAULT_WEIGHTS.fardCongregationOther ?? 1350)).toLocaleString('ar-EG')}
                </button>
              </div>
            )}
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <button
              type="button"
              onClick={() => setIsSunnahListOpen((open) => !open)}
              aria-expanded={isSunnahListOpen}
              className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100 active:scale-[0.99] transition-all"
            >
              <span className="flex items-center gap-2 text-xs font-black text-slate-700 header-font">
                <Sparkle className="w-4 h-4 text-emerald-500" />
                سنن الصلاة
                <span className="text-[10px] font-bold text-slate-400">({selectedSunnahs.length} من {allPrayerSunnahs.length})</span>
              </span>
              <span className="flex items-center gap-2">
                {selectedSunnahsPoints > 0 && (
                  <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-0.5">+{selectedSunnahsPoints.toLocaleString('ar-EG')}</span>
                )}
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isSunnahListOpen ? 'rotate-180' : ''}`} />
              </span>
            </button>

            {selectedSunnahs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedSunnahs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSunnahInPrayer(activePrayer, s.id, s.label)}
                    title="إلغاء الاحتساب"
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-[10px] font-bold text-emerald-700"
                  >
                    <Check className="w-3 h-3" />
                    {s.label}
                    <X className="w-3 h-3 opacity-50" />
                  </button>
                ))}
              </div>
            )}

            {isSunnahListOpen && (
              <div className="rounded-2xl border border-slate-100 bg-white overflow-hidden animate-in slide-in-from-top-2 duration-200">
                {prayerSunnahGroups.map((group, groupIndex) => (
                  <div key={group.title} className={groupIndex > 0 ? 'border-t border-slate-100' : ''}>
                    <div className="px-3 pt-3 pb-1 text-[10px] font-black text-slate-400 header-font">{group.title}</div>
                    <ul>
                      {group.items.map((s) => {
                        const isChecked = activeSunnahIds.includes(s.id);
                        return (
                          <li key={s.id}>
                            <button
                              type="button"
                              onClick={() => toggleSunnahInPrayer(activePrayer, s.id, s.label)}
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-right transition-colors ${isChecked ? 'bg-emerald-50' : 'bg-white'}`}
                            >
                              <span className="flex items-center gap-2">
                                <span className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${isChecked ? 'bg-emerald-600 border-emerald-600' : 'border-slate-300 bg-white'}`}>
                                  {isChecked && <Check className="w-3 h-3 text-white" />}
                                </span>
                                <span className={`text-[11px] font-bold header-font ${isChecked ? 'text-emerald-800' : 'text-slate-600'}`}>{s.label}</span>
                              </span>
                              <span className={`text-[10px] font-black font-mono shrink-0 ${isChecked ? 'text-emerald-700' : 'text-slate-400'}`}>+{s.points.toLocaleString('ar-EG')}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. نوافل الصلاة والقيام */}
      <div id="entry-nawafil" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 scroll-mt-24 transition-shadow">
        <div className="flex items-center gap-2 mb-6"><Clock className="w-5 h-5 text-emerald-500" /><h3 className="font-bold text-slate-800 header-font text-lg">نوافل الصلاة</h3></div>
        <div className="space-y-4">
          {[{ label: 'صلاة الضحى (دقيقة)', field: 'duhaDuration' as const }, { label: 'الوتر (دقيقة)', field: 'witrDuration' as const }, { label: 'قيام الليل (دقيقة)', field: 'qiyamDuration' as const }].map(field => (
            <div key={field.field} className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl">
              <span className="text-xs font-bold text-slate-700 header-font">{field.label}</span>
              <div className="flex items-center gap-2">
                <button onClick={() => updateSection('nawafil', { [field.field]: Math.max(0, (log.nawafil?.[field.field] || 0) - 5) })} className="p-1.5 bg-white border border-slate-200 rounded-xl"><Minus className="w-4 h-4 text-slate-400" /></button>
                <div className="bg-white border border-slate-200 rounded-xl px-3 py-1 min-w-[3.2rem] flex items-center justify-center"><span className="text-base font-black text-slate-800 tabular-nums">{log.nawafil?.[field.field] || 0}</span></div>
                <button onClick={() => updateSection('nawafil', { [field.field]: (log.nawafil?.[field.field] || 0) + 5 }, `أطال في ${field.label.split(' ')[0]}`, 'prayer')} className="p-1.5 bg-white border border-slate-200 rounded-xl"><Plus className="w-4 h-4 text-slate-400" /></button>
              </div>
            </div>
          ))}
          <button onClick={() => updateSection('nawafil', { fasting: !log.nawafil?.fasting }, !log.nawafil?.fasting ? 'صائم محتسب' : undefined, 'sunnah')} className={`w-full p-4 rounded-3xl border flex items-center justify-between transition-all ${log.nawafil?.fasting ? 'bg-orange-500 border-orange-500 text-white shadow-lg' : 'bg-slate-50 border-slate-100 text-slate-500'}`}><span className="font-bold text-sm">صيام يوم كامل</span>{log.nawafil?.fasting ? <span className="text-xs font-black">+1500 نقطة</span> : <div className="w-5 h-5 border-2 border-slate-300 rounded-full" />}</button>
        </div>
      </div>

      {/* 3. ورد القرآن الكريم */}
      <div id="entry-quran" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 scroll-mt-24 transition-shadow">
        <div className="flex items-center gap-2 mb-6"><Book className="w-5 h-5 text-emerald-500" /><h3 className="font-bold text-slate-800 header-font text-lg">ورد القرآن</h3></div>
        
        {/* حقول الختمة والسورة الجديدة */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100 space-y-2">
            <div className="flex items-center gap-2 mb-1">
              <Hash className="w-4 h-4 text-emerald-600" />
              <span className="text-[11px] font-black text-emerald-800 header-font">رقم الختمة الحالية</span>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => updateSection('quran', { khatmaNumber: Math.max(1, (log.quran.khatmaNumber || 1) - 1) })} className="p-1.5 bg-white rounded-lg border border-emerald-200 shadow-sm"><Minus className="w-3.5 h-3.5 text-emerald-600" /></button>
              <span className="text-lg font-black font-mono text-emerald-900 flex-1 text-center">{log.quran.khatmaNumber || 1}</span>
              <button onClick={() => updateSection('quran', { khatmaNumber: (log.quran.khatmaNumber || 1) + 1 })} className="p-1.5 bg-white rounded-lg border border-emerald-200 shadow-sm"><Plus className="w-3.5 h-3.5 text-emerald-600" /></button>
            </div>
          </div>
          
          <div className="bg-amber-50/50 p-4 rounded-2xl border border-amber-100 space-y-2">
            <div className="flex items-center gap-2 mb-1">
              <BookMarked className="w-4 h-4 text-amber-600" />
              <span className="text-[11px] font-black text-amber-800 header-font">اسم السورة / الموضع</span>
            </div>
            <textarea 
              rows={1}
              value={log.quran.surahName || ''}
              onChange={(e) => updateSection('quran', { surahName: e.target.value })}
              placeholder="مثال: البقرة، من آية ١ إلى ٥٠.."
              className="w-full bg-white border border-amber-200 rounded-xl p-2.5 text-xs font-bold outline-none focus:border-amber-400 transition-all resize-none leading-relaxed"
            />
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-slate-100">
          {[{ label: 'ورد السماع (أرباع)', field: 'hifzRub' as const }, { label: 'ورد القراءة (أرباع)', field: 'revisionRub' as const }].map(q => (
            <div key={q.field} className="flex items-center justify-between p-3 bg-slate-50 rounded-2xl">
              <span className="text-sm font-bold text-slate-700 header-font">{q.label}</span>
              <div className="flex items-center gap-3">
                <button onClick={() => updateSection('quran', { [q.field]: Math.max(0, (log.quran as any)[q.field] - 1) })} className="p-2 bg-white border border-slate-200 rounded-xl"><Minus className="w-4 h-4 text-slate-400" /></button>
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-1.5 min-w-[3.5rem] flex items-center justify-center"><span className="text-xl font-black text-slate-800 tabular-nums">{(log.quran as any)[q.field]}</span></div>
                <button onClick={() => updateSection('quran', { [q.field]: (log.quran as any)[q.field] + 1 }, `أتمَّ ربعاً في ${q.label}`, 'quran')} className="p-2 bg-white border border-slate-200 rounded-xl"><Plus className="w-4 h-4 text-slate-400" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. الأذكار والتحصين */}
      <div id="entry-athkar" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 scroll-mt-24 transition-shadow">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2"><ScrollText className="w-5 h-5 text-emerald-500" /><h3 className="font-bold text-slate-800 header-font text-lg">الأذكار</h3></div>
          <button onClick={() => setIsAddingDhikr(!isAddingDhikr)} className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
            {isAddingDhikr ? <X className="w-5 h-5" /> : <PlusCircle className="w-5 h-5" />}
          </button>
        </div>

        {isAddingDhikr && (
          <div className="mb-6 p-4 bg-slate-50 rounded-2xl border border-emerald-100 space-y-3 animate-in slide-in-from-top duration-300">
            <input type="text" placeholder="اسم الذكر (مثال: سبحان الله وبحمده)" value={newDhikrName} onChange={(e) => setNewDhikrName(e.target.value)} className="w-full p-3 rounded-xl border border-slate-200 text-xs font-bold outline-none focus:border-emerald-500" />
            <button onClick={handleAddCustomDhikr} className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold text-xs">إضافة الذكر للعدادات</button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
          {([
            { id: 'morning', label: 'أذكار الصباح', short: 'الصباح' },
            { id: 'evening', label: 'أذكار المساء', short: 'المساء' },
            { id: 'sleep', label: 'أذكار النوم', short: 'النوم' },
            { id: 'travel', label: 'أذكار السفر', short: 'السفر' },
          ] as const).map(({ id, label, short }) => {
            const isChecked = Boolean(log.athkar.checklists?.[id]);
            return (
              <button 
                key={id} 
                onClick={() => updateSection('athkar', { checklists: { ...log.athkar.checklists, [id]: !isChecked } }, !isChecked ? `أتمَّ ${label}` : undefined, 'athkar')} 
                className={`flex items-center justify-center py-3 px-2 rounded-2xl border transition-all active:scale-95 ${isChecked ? 'bg-emerald-600 text-white border-emerald-600 shadow-md font-black' : 'bg-slate-50 text-slate-500 border-slate-100 font-bold hover:bg-slate-100'}`}
                title={label}
              >
                <span className="text-xs">أذكار {short}</span>
              </button>
            );
          })}
        </div>

        {onSwitchTab && (
          <div className="mb-6 p-4 bg-emerald-50/40 rounded-2xl border border-dashed border-emerald-200/60 text-center text-slate-700">
            <p className="text-[11px] font-bold leading-normal mb-2.5">
              ✨ تفضل قراءة وحساب أورادك بلمسات تفاعليّة تصفيرية؟
            </p>
            <button 
              onClick={() => onSwitchTab('athkar')}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black header-font shadow-md transition-all active:scale-95 inline-flex items-center gap-1"
            >
              افتح شاشة الأذكار التفاعلية 🌅
            </button>
          </div>
        )}

        <div className="space-y-3">
          {DEFAULT_DHIKR_LIST.map(d => counterItem(d.label, d.id, <Zap className="w-4 h-4" />))}
          {customDhikrs.map(d => counterItem(d.label, d.key, <Sparkle className="w-4 h-4" />, () => handleRemoveCustomDhikr(d.id)))}
        </div>
      </div>

      {/* 5. طلب العلم والقراءة */}
      <div id="entry-knowledge" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 scroll-mt-24 transition-shadow">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-emerald-500" />
            <h3 className="font-bold text-slate-800 header-font text-lg">طلب العلم والقراءة</h3>
          </div>
          <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-1 rounded-xl font-bold header-font">
            نفس النقاط: {weights.pointsPerPage || 2} ن/صفحة أو دقيقة سماع
          </span>
        </div>
        <div className="space-y-4">
          {[
            { label: 'علم شرعي (دقيقة)', field: 'shariDuration' as const, step: 5, icon: <GraduationCap className="w-4 h-4 text-emerald-600" /> },
            { label: 'قراءة عامة (دقيقة)', field: 'readingDuration' as const, step: 5, icon: <BookOpen className="w-4 h-4 text-blue-600" /> },
            { label: 'عدد الصفحات المقروءة', field: 'readingPages' as const, step: 1, icon: <Book className="w-4 h-4 text-amber-600" /> },
            { label: 'سماع أو بودكاست (دقيقة)', field: 'audioDuration' as const, step: 5, badge: `نفس نقاط الصفحة: +${weights.pointsPerPage || 2} ن/د`, icon: <Headphones className="w-4 h-4 text-purple-600" /> }
          ].map(k => {
            const currentVal = ((log.knowledge as any)?.[k.field] || 0);
            return (
              <div key={k.field} className="flex items-center justify-between p-3.5 bg-slate-50 hover:bg-slate-100/70 transition-colors rounded-2xl">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white rounded-xl shadow-xs border border-slate-100 shrink-0">
                    {k.icon}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-700 header-font block">{k.label}</span>
                    {k.badge && (
                      <span className="text-[9px] text-purple-700 font-bold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200/60 inline-block mt-0.5">
                        {k.badge}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => updateSection('knowledge', { [k.field]: Math.max(0, currentVal - k.step) })} className="p-1.5 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 active:scale-95 transition-all"><Minus className="w-4 h-4 text-slate-400" /></button>
                  <div className="bg-white border border-slate-200 rounded-xl px-3 py-1 min-w-[3.2rem] flex items-center justify-center"><span className="text-base font-black text-slate-800 tabular-nums">{currentVal}</span></div>
                  <button onClick={() => updateSection('knowledge', { [k.field]: currentVal + k.step }, `اجتهد في ${k.label}`, 'knowledge')} className="p-1.5 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 active:scale-95 transition-all"><Plus className="w-4 h-4 text-slate-400" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 6. ورد الدعاء */}
      <div id="entry-dua" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 scroll-mt-24 transition-shadow">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-emerald-500" />
            <h3 className="font-bold text-slate-800 header-font text-lg">ورد الدعاء</h3>
          </div>
          <button onClick={() => setIsAddingDua(!isAddingDua)} className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-all">
            {isAddingDua ? <X className="w-5 h-5" /> : <PlusCircle className="w-5 h-5" />}
          </button>
        </div>

        {isAddingDua && (
          <div className="mb-6 p-4 bg-slate-50 rounded-2xl border border-emerald-100 space-y-3 animate-in slide-in-from-top duration-300">
            <textarea 
              rows={2}
              placeholder="اكتب دعاءك هنا (سيتم حفظه في قائمة أدعيتك الخاصة).." 
              value={newDuaText} 
              onChange={(e) => setNewDuaText(e.target.value)} 
              className="w-full p-4 rounded-xl border border-slate-200 text-xs font-bold outline-none focus:border-emerald-500 resize-none leading-relaxed"
            />
            <button 
              onClick={handleAddDua} 
              className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold text-xs shadow-md active:scale-95 transition-all"
            >
              حفظ الدعاء في الورد
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3">
          {myDuas.map(dua => (
            <div key={dua.id} className="flex items-start gap-2 group">
              <button 
                onClick={() => toggleDuaSelection(dua.id)} 
                className={`flex-1 flex items-start gap-3 p-4 rounded-2xl border transition-all text-right ${log.duaIdsCompleted?.includes(dua.id) ? 'bg-emerald-600 border-emerald-600 text-white shadow-md' : 'bg-slate-50 border-slate-100 text-slate-600 hover:bg-white'}`}
              >
                <div className={`mt-0.5 shrink-0 w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${log.duaIdsCompleted?.includes(dua.id) ? 'bg-white/20 border-white/40' : 'bg-white border-slate-300'}`}>
                  {log.duaIdsCompleted?.includes(dua.id) && <Check className="w-3.5 h-3.5 text-white" />}
                </div>
                <span className="text-[11px] font-bold header-font leading-relaxed break-words whitespace-pre-wrap flex-1">
                  {dua.text}
                </span>
              </button>
              <button 
                onClick={() => handleRemoveDua(dua.id)} 
                className="p-3 mt-1 text-rose-300 hover:text-rose-500 transition-colors opacity-0 group-hover:opacity-100"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {myDuas.length === 0 && !isAddingDua && (
            <div className="text-center py-6 border-2 border-dashed border-slate-100 rounded-2xl">
              <p className="text-[10px] text-slate-400 font-bold header-font">أضف أدعيتك المأثورة أو الخاصة لتلهج بها في يومك.</p>
            </div>
          )}
        </div>
      </div>

      {/* 7. الأعمال المخصصة والسنن */}
      <div id="entry-custom" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100 scroll-mt-24 transition-shadow">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Tags className="w-5 h-5 text-emerald-500" />
            <h3 className="font-bold text-slate-800 header-font text-lg">أعمال مخصصة</h3>
          </div>
          <button onClick={() => setIsAddingSunnah(!isAddingSunnah)} className="p-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-all">
            {isAddingSunnah ? <X className="w-5 h-5" /> : <PlusCircle className="w-5 h-5" />}
          </button>
        </div>

        {isAddingSunnah && (
          <div className="mb-6 p-4 bg-slate-50 rounded-2xl border border-emerald-100 space-y-3 animate-in slide-in-from-top duration-300">
            <input type="text" placeholder="اسم العمل (مثال: صلة رحم)" value={newSunnahName} onChange={(e) => setNewSunnahName(e.target.value)} className="w-full p-3 rounded-xl border border-slate-200 text-xs font-bold outline-none focus:border-emerald-500" />
            <div className="flex gap-2">
              <input type="number" placeholder="النقاط" value={newSunnahPoints} onChange={(e) => setNewSunnahPoints(e.target.value)} className="w-24 p-3 rounded-xl border border-slate-200 text-xs font-bold outline-none text-center" />
              <button onClick={handleAddCustomSunnah} className="flex-1 bg-emerald-600 text-white rounded-xl font-bold text-xs">إضافة العمل</button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2">
          {(weights.customSunnahs || []).map(s => (
            <div key={s.id} className="flex items-center gap-2">
              <button 
                onClick={() => toggleCustomSunnahSelection(s.id, s.name)} 
                className={`flex-1 flex items-center justify-between p-4 rounded-2xl border transition-all ${log.customSunnahIds.includes(s.id) ? 'bg-emerald-600 border-emerald-600 text-white shadow-md' : 'bg-slate-50 border-slate-100 text-slate-500'}`}
              >
                <div className="flex items-center gap-3">
                  {log.customSunnahIds.includes(s.id) ? <CheckCircle2 className="w-4 h-4" /> : <Sparkle className="w-4 h-4 text-emerald-500" />}
                  <span className="text-xs font-bold">{s.name}</span>
                </div>
                <span className="text-[10px] font-black font-mono">+{s.points}</span>
              </button>
              <button onClick={() => handleRemoveCustomSunnah(s.id)} className="p-4 text-rose-300 hover:text-rose-500 transition-colors"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {(!weights.customSunnahs || weights.customSunnahs.length === 0) && !isAddingSunnah && (
            <p className="text-center text-[10px] text-slate-400 font-bold py-4">أضف أعمالك الخاصة (صدقة، صلة رحم، بر..) لترصد تقدمك فيها.</p>
          )}
        </div>
      </div>

      {/* 8. ساعات النوم والراحة */}
      <div id="entry-sleep" className="scroll-mt-24 rounded-3xl transition-shadow">
        <SleepHoursEntry
          log={log}
          onUpdate={onUpdate}
        />
      </div>

      {/* 9. محاسبة النفس والذنوب (بدلاً من زر العبء الروحي) */}
      <div id="entry-sins" className="scroll-mt-24 rounded-3xl transition-shadow">
        <SinsAccountability
          log={log}
          weights={weights}
          onUpdate={onUpdate}
          onUpdateWeights={onUpdateWeights}
        />
      </div>

      {/* 10. المجاهدة ومغالبة النفس */}
      <div id="entry-jihad" className="bg-white p-4 sm:p-5 rounded-3xl shadow-sm border border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 scroll-mt-24 transition-shadow">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="p-2.5 bg-rose-50 text-rose-500 rounded-2xl">
            <Heart className={`w-5 h-5 ${log.jihadFactor > 1 ? 'fill-rose-500 text-rose-500' : 'text-rose-400'}`} />
          </div>
          <div>
            <span className="text-xs font-black text-slate-800 header-font block">
              معامل المجاهدة ومغالبة النفس
            </span>
            <span className="text-[10px] text-slate-400 font-bold block">
              مضاعفة إيمانية للمجاهدة في مواسم الفتور أو المشقة
            </span>
          </div>
        </div>

        <div className="flex gap-1.5 w-full sm:w-auto">
          {[
            { factor: 1.0, label: 'طبيعي' },
            { factor: 1.05, label: 'مجاهدة (+5%)' },
            { factor: 1.1, label: 'شديدة (+10%)' }
          ].map(item => (
            <button
              key={item.factor}
              type="button"
              onClick={() => onUpdate({ ...log, jihadFactor: item.factor })}
              className={`flex-1 sm:flex-initial px-3 py-2 rounded-xl text-xs font-black transition-all header-font ${
                log.jihadFactor === item.factor
                  ? 'bg-rose-500 text-white shadow-sm scale-105'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tasbih && (
        <VoiceTasbihSheet
          title={tasbih.label}
          count={log.athkar.counters[tasbih.field] || 0}
          onIncrement={() => updateSection('athkar', { counters: { ...log.athkar.counters, [tasbih.field]: (log.athkar.counters[tasbih.field] || 0) + 1 } }, undefined, 'athkar')}
          onReset={() => updateSection('athkar', { counters: { ...log.athkar.counters, [tasbih.field]: 0 } })}
          onClose={() => setTasbih(null)}
        />
      )}
    </div>
  );
};

export default DailyEntry;
