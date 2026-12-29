import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Clock, GripVertical, Moon, Pencil, Plus, RotateCcw, Sun, X } from 'lucide-react';
import { AppWeights, DailyLog, PrayerName } from '../types';
import { SURROUNDING_SUNNAH_LIST } from '../constants';
import { getPrayerTimesForDate, getUserLocationAndMethod } from '../utils/prayerTimes';

export interface DayStation {
  id: string;
  label: string;
  short: string;
  group: string;
  hour: number; // 0-24, وقت معتاد
  timeLabel: string;
  done: boolean;
  /** تفاصيل حقيقية من بيانات اليوم تظهر تحت المحطة، مثل مقدار ورد القرآن المنجز */
  detail?: string;
  targetId: string;
  prayer?: PrayerName;
  /** الوقت الافتراضي قبل أي تعديل يدوي */
  defaultHour?: number;
  /** هل حدّد المستخدم وقت هذه المحطة بنفسه؟ */
  customTime?: boolean;
}

interface DayCircleProps {
  log: DailyLog;
  weights: AppWeights;
  currentDate: string;
  customDhikrs: { id: string; label: string; key: string }[];
  myDuas: { id: string; text: string }[];
  onOpenStation: (station: DayStation) => void;
}

const STORAGE_KEY = 'awrad_day_stations_v1';
const TIMES_STORAGE_KEY = 'awrad_day_station_times_v1';

const DEFAULT_STATION_IDS = [
  'prayer-fajr',
  'athkar-morning',
  'quran-revision',
  'nawafil-duha',
  'prayer-dhuhr',
  'dhikr-salawat',
  'prayer-asr',
  'athkar-evening',
  'prayer-maghrib',
  'prayer-isha',
  'athkar-sleep',
];

const PRAYER_META: { name: PrayerName; key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'; short: string }[] = [
  { name: PrayerName.FAJR, key: 'fajr', short: 'الفجر' },
  { name: PrayerName.DHUHR, key: 'dhuhr', short: 'الظهر' },
  { name: PrayerName.ASR, key: 'asr', short: 'العصر' },
  { name: PrayerName.MAGHRIB, key: 'maghrib', short: 'المغرب' },
  { name: PrayerName.ISHA, key: 'isha', short: 'العشاء' },
];

const RAWATIB: { id: string; label: string; prayer: PrayerName; offset: number }[] = [
  { id: 'fajr_pre', label: 'سنة الفجر (ركعتان قبلية)', prayer: PrayerName.FAJR, offset: -0.15 },
  { id: 'dhuhr_pre', label: 'سنة الظهر (4 ركعات قبلية)', prayer: PrayerName.DHUHR, offset: -0.15 },
  { id: 'dhuhr_post', label: 'سنة الظهر (ركعتان بعدية)', prayer: PrayerName.DHUHR, offset: 0.25 },
  { id: 'asr_pre', label: 'سنة العصر (4 ركعات قبلية)', prayer: PrayerName.ASR, offset: -0.15 },
  { id: 'maghrib_post', label: 'سنة المغرب (ركعتان بعدية)', prayer: PrayerName.MAGHRIB, offset: 0.25 },
  { id: 'isha_post', label: 'سنة العشاء (ركعتان بعدية)', prayer: PrayerName.ISHA, offset: 0.25 },
];

const DEFAULT_DHIKRS = [
  { id: 'salawat', label: 'الصلاة على النبي' },
  { id: 'hawqalah', label: 'الحوقلة' },
  { id: 'tahlil', label: 'لا إله إلا الله' },
  { id: 'baqiyat', label: 'الباقيات الصالحات' },
  { id: 'istighfar', label: 'الاستغفار' },
];

/** تحويل الساعة العشرية إلى قيمة منتقي الوقت HH:MM */
function hourToTimeValue(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60) % 60;
  return `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}`;
}

/** تحويل قيمة منتقي الوقت HH:MM إلى ساعة عشرية، أو null إن كانت غير صالحة */
function timeValueToHour(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh > 23 || mm > 59) return null;
  return hh + mm / 60;
}

function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60) % 60;
  const period = hh >= 12 ? 'م' : 'ص';
  const display = hh % 12 === 0 ? 12 : hh % 12;
  return `${display}:${mm.toString().padStart(2, '0')} ${period}`;
}

/** زاوية المحطة على الدائرة: الفجر يمينًا أسفل المركز، الظهر أعلى، المغرب يسارًا، ومنتصف الليل أسفل. */
function hourToAngle(hour: number): number {
  let h = ((hour % 24) + 24) % 24;
  if (h < 5) h += 24; // بعد منتصف الليل يكمل الليل
  if (h <= 17.5) return -30 + ((h - 5) / 12.5) * 210; // النهار: -30 .. 180
  return 180 + ((h - 17.5) / 11.5) * 150; // الليل: 180 .. 330
}

function angleToPos(angleDeg: number, radiusPct: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    left: `${50 + radiusPct * Math.cos(rad)}%`,
    top: `${50 - radiusPct * Math.sin(rad)}%`,
  };
}

const STARS = Array.from({ length: 70 }, (_, i) => {
  const x = ((i * 37.7) % 100) / 100;
  const y = ((i * 53.3) % 100) / 100;
  const dx = x - 0.5;
  const dy = y - 0.5;
  return { x, y, r: 0.6 + ((i * 7) % 10) / 8, inside: true };
}).filter((s) => s.inside);

const DayCircle: React.FC<DayCircleProps> = ({ log, weights, currentDate, customDhikrs, myDuas, onOpenStation }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((x) => typeof x === 'string')) return parsed;
    } catch { /* الافتراضي */ }
    return DEFAULT_STATION_IDS;
  });
  // أوقات معدّلة يدويًا لكل محطة (HH:MM)، تُحفظ محليًا بجانب اختيار المحطات
  const [customTimes, setCustomTimes] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(TIMES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const clean: Record<string, string> = {};
        Object.entries(parsed).forEach(([id, value]) => {
          if (typeof value === 'string' && timeValueToHour(value) !== null) clean[id] = value;
        });
        return clean;
      }
    } catch { /* لا أوقات معدّلة */ }
    return {};
  });
  const [editing, setEditing] = useState(false);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 60000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedIds)); } catch { /* تجاهل */ }
  }, [selectedIds]);

  useEffect(() => {
    try { localStorage.setItem(TIMES_STORAGE_KEY, JSON.stringify(customTimes)); } catch { /* تجاهل */ }
  }, [customTimes]);

  const catalog = useMemo<DayStation[]>(() => {
    const { lat, lng, tzOffset, isEgyptianMethod } = getUserLocationAndMethod();
    const date = new Date(currentDate.replace(/-/g, '/'));
    const { rawTimes } = getPrayerTimesForDate(date, lat, lng, tzOffset, isEgyptianMethod);
    const t = {
      fajr: rawTimes.fajr, sunrise: rawTimes.sunrise, dhuhr: rawTimes.dhuhr,
      asr: rawTimes.asr, maghrib: rawTimes.maghrib, isha: rawTimes.isha,
    };
    const prayerHour = (name: PrayerName) => {
      const meta = PRAYER_META.find((p) => p.name === name);
      return meta ? t[meta.key] : 12;
    };
    const list: DayStation[] = [];
    const add = (s: Omit<DayStation, 'timeLabel'>) => list.push({ ...s, timeLabel: formatHour(s.hour) });

    // الصلوات الخمس
    PRAYER_META.forEach((p) => add({
      id: `prayer-${p.key}`, label: `صلاة ${p.short}`, short: p.short, group: 'الصلوات الخمس',
      hour: t[p.key], done: Boolean(log.prayers?.[p.name]?.performed), targetId: 'entry-prayers', prayer: p.name,
    }));
    // السنن الرواتب
    RAWATIB.forEach((s) => add({
      id: `rawatib-${s.id}`, label: s.label, short: s.label.split(' (')[0], group: 'السنن الرواتب',
      hour: prayerHour(s.prayer) + s.offset,
      done: Boolean(log.prayers?.[s.prayer]?.surroundingSunnahIds?.includes(s.id)),
      targetId: 'entry-prayers', prayer: s.prayer,
    }));
    // سنن من الوضوء إلى ختم الصلاة
    SURROUNDING_SUNNAH_LIST.forEach((s) => add({
      id: `sunnah-${s.id}`, label: s.label, short: s.label, group: 'سنن الصلاة',
      hour: t.fajr,
      done: Object.values(log.prayers || {}).some((p: any) => p?.surroundingSunnahIds?.includes(s.id)),
      targetId: 'entry-prayers',
    }));
    // النوافل والصيام
    add({ id: 'nawafil-duha', label: 'صلاة الضحى', short: 'الضحى', group: 'النوافل والصيام', hour: Math.min(t.sunrise + 2.5, t.dhuhr - 0.75), done: (log.nawafil?.duhaDuration || 0) > 0, targetId: 'entry-nawafil' });
    add({ id: 'nawafil-witr', label: 'الوتر', short: 'الوتر', group: 'النوافل والصيام', hour: t.isha + 0.75, done: (log.nawafil?.witrDuration || 0) > 0, targetId: 'entry-nawafil' });
    add({ id: 'nawafil-qiyam', label: 'قيام الليل', short: 'القيام', group: 'النوافل والصيام', hour: 3.5, done: (log.nawafil?.qiyamDuration || 0) > 0, targetId: 'entry-nawafil' });
    add({ id: 'nawafil-fasting', label: 'صيام يوم كامل', short: 'الصيام', group: 'النوافل والصيام', hour: t.fajr, done: Boolean(log.nawafil?.fasting), targetId: 'entry-nawafil' });
    // ورد القرآن (قراءة): يأخذ بياناته من مصدرَي اليوم الحقيقيين معًا —
    // أرباع القراءة المسجلة في صفحة التسجيل (revisionRub)، وصفحات مخطط الورد
    // في صفحة القرآن (readPages داخل نطاق wardPlan). أيهما سُجّل يُحتسب،
    // ويُعرض كل مصدر بمقداره وحده دون جمعهما حتى لا يتضاعف الاحتساب.
    const revisionRub = log.quran?.revisionRub || 0;
    const readPages = [...new Set(log.quran?.readPages || [])];
    const wardPlan = log.quran?.wardPlan;
    const wardTarget = wardPlan
      ? Math.max(wardPlan.targetPagesCount || 0, (wardPlan.endPage || 0) - (wardPlan.startPage || 0) + 1, 0)
      : 0;
    const wardCompleted = wardPlan
      ? readPages.filter((p) => p >= wardPlan.startPage && p <= wardPlan.endPage).length
      : 0;
    const quranDetailParts: string[] = [];
    if (wardPlan && wardTarget > 0 && (wardCompleted > 0 || revisionRub > 0)) {
      const wardPercent = Math.min(100, Math.round((wardCompleted / wardTarget) * 100));
      quranDetailParts.push(`ورد اليوم ${wardCompleted} من ${wardTarget} صفحة · ${wardPercent}٪`);
    } else if (readPages.length > 0) {
      quranDetailParts.push(`قرأت اليوم ${readPages.length} صفحة`);
    }
    if (revisionRub > 0) quranDetailParts.push(`${revisionRub} ربع قراءة`);
    const quranPlace = (log.quran?.surahName || '').trim();
    if (quranPlace && quranDetailParts.length > 0) quranDetailParts.push(quranPlace);
    add({
      id: 'quran-revision', label: 'ورد القرآن (قراءة)', short: 'القرآن', group: 'ورد القرآن',
      hour: t.sunrise + 0.75,
      done: revisionRub > 0 || wardCompleted > 0 || readPages.length > 0,
      detail: quranDetailParts.length > 0 ? quranDetailParts.join(' · ') : undefined,
      targetId: 'entry-quran',
    });
    add({ id: 'quran-hifz', label: 'ورد القرآن (سماع)', short: 'سماع القرآن', group: 'ورد القرآن', hour: t.sunrise + 1.5, done: (log.quran?.hifzRub || 0) > 0, targetId: 'entry-quran' });
    // الأذكار
    add({ id: 'athkar-morning', label: 'أذكار الصباح', short: 'الصباح', group: 'الأذكار', hour: t.fajr + 0.55, done: Boolean(log.athkar?.checklists?.morning), targetId: 'entry-athkar' });
    add({ id: 'athkar-evening', label: 'أذكار المساء', short: 'المساء', group: 'الأذكار', hour: Math.min(t.asr + 1.33, t.maghrib - 0.5), done: Boolean(log.athkar?.checklists?.evening), targetId: 'entry-athkar' });
    add({ id: 'athkar-sleep', label: 'أذكار النوم', short: 'النوم', group: 'الأذكار', hour: 22, done: Boolean(log.athkar?.checklists?.sleep), targetId: 'entry-athkar' });
    add({ id: 'athkar-travel', label: 'أذكار السفر', short: 'السفر', group: 'الأذكار', hour: 10, done: Boolean(log.athkar?.checklists?.travel), targetId: 'entry-athkar' });
    // عدادات الذكر
    [...DEFAULT_DHIKRS, ...customDhikrs.map((d) => ({ id: d.key, label: d.label }))].forEach((d) => add({
      id: `dhikr-${d.id}`, label: d.label, short: d.id === 'salawat' ? 'ذكر' : d.label, group: 'عدادات الذكر',
      hour: t.dhuhr + 1.4, done: (log.athkar?.counters?.[d.id] || 0) > 0, targetId: 'entry-athkar',
    }));
    // طلب العلم والقراءة
    add({ id: 'knowledge-shari', label: 'علم شرعي', short: 'العلم', group: 'طلب العلم والقراءة', hour: 20, done: (log.knowledge?.shariDuration || 0) > 0, targetId: 'entry-knowledge' });
    add({ id: 'knowledge-reading', label: 'قراءة عامة', short: 'القراءة', group: 'طلب العلم والقراءة', hour: 20.5, done: (log.knowledge?.readingDuration || 0) > 0, targetId: 'entry-knowledge' });
    add({ id: 'knowledge-pages', label: 'عدد الصفحات المقروءة', short: 'الصفحات', group: 'طلب العلم والقراءة', hour: 20.5, done: (log.knowledge?.readingPages || 0) > 0, targetId: 'entry-knowledge' });
    add({ id: 'knowledge-audio', label: 'سماع أو بودكاست', short: 'السماع', group: 'طلب العلم والقراءة', hour: 21, done: (log.knowledge?.audioDuration || 0) > 0, targetId: 'entry-knowledge' });
    // ورد الدعاء
    myDuas.forEach((d) => add({
      id: `dua-${d.id}`, label: d.text.length > 40 ? `${d.text.slice(0, 40)}…` : d.text, short: 'دعاء', group: 'ورد الدعاء',
      hour: 21, done: Boolean(log.duaIdsCompleted?.includes(d.id)), targetId: 'entry-dua',
    }));
    // أعمال مخصصة
    (weights.customSunnahs || []).forEach((s) => add({
      id: `custom-${s.id}`, label: s.name, short: s.name, group: 'أعمال مخصصة',
      hour: 12, done: Boolean(log.customSunnahIds?.includes(s.id)), targetId: 'entry-custom',
    }));
    // بقية أقسام التسجيل
    add({ id: 'sleep-hours', label: 'ساعات النوم والراحة', short: 'الراحة', group: 'أقسام أخرى', hour: 23, done: (log.sleep?.sessions?.length || 0) > 0 || (log.sleep?.hours || 0) > 0, targetId: 'entry-sleep' });
    add({ id: 'sins', label: 'محاسبة النفس', short: 'المحاسبة', group: 'أقسام أخرى', hour: 21.5, done: Boolean(log.sins?.repented), targetId: 'entry-sins' });
    add({ id: 'jihad', label: 'المجاهدة ومغالبة النفس', short: 'المجاهدة', group: 'أقسام أخرى', hour: 12, done: (log.jihadFactor || 1) > 1, targetId: 'entry-jihad' });

    return list;
  }, [log, weights, currentDate, customDhikrs, myDuas]);

  const byId = useMemo(() => new Map(catalog.map((s) => [s.id, s])), [catalog]);
  // المحطات المختارة بوقتها الفعلي: المعدّل يدويًا إن وُجد، وإلا المعتاد/مواقيت الصلاة
  const stations = useMemo(
    () => (selectedIds.map((id) => byId.get(id)).filter(Boolean) as DayStation[]).map((s) => {
      const custom = customTimes[s.id] ? timeValueToHour(customTimes[s.id]) : null;
      const hour = custom !== null ? custom : s.hour;
      return { ...s, hour, timeLabel: formatHour(hour), defaultHour: s.hour, customTime: custom !== null };
    }),
    [selectedIds, byId, customTimes],
  );

  const doneCount = stations.filter((s) => s.done).length;
  const percent = stations.length ? Math.round((doneCount / stations.length) * 100) : 0;

  const nowHour = new Date().getHours() + new Date().getMinutes() / 60;
  const currentStation = useMemo(() => {
    if (!stations.length) return null;
    const sorted = [...stations].sort((a, b) => hourToAngle(a.hour) - hourToAngle(b.hour));
    const nowAngle = hourToAngle(nowHour);
    const passed = sorted.filter((s) => hourToAngle(s.hour) <= nowAngle);
    const lastPassed = passed[passed.length - 1];
    if (lastPassed && !lastPassed.done) return lastPassed;
    return sorted.find((s) => !s.done && hourToAngle(s.hour) > nowAngle)
      || sorted.find((s) => !s.done)
      || lastPassed
      || sorted[0];
  }, [stations, nowHour]);

  // أنيميشن الصح عند إتمام محطة أثناء وجود المستخدم في الصفحة
  const prevDoneRef = useRef<Map<string, boolean> | null>(null);
  useEffect(() => {
    const current = new Map(stations.map((s) => [s.id, s.done]));
    if (prevDoneRef.current) {
      for (const s of stations) {
        if (s.done && prevDoneRef.current.get(s.id) === false) {
          setCelebration(s.label);
          const t = setTimeout(() => setCelebration(null), 2200);
          prevDoneRef.current = current;
          return () => clearTimeout(t);
        }
      }
    }
    prevDoneRef.current = current;
  }, [stations]);

  // الساعة الفعلية لأي محطة في الكتالوج مع مراعاة وقتها المعدّل
  const effectiveHour = (id: string, times: Record<string, string> = customTimes) => {
    const custom = times[id] ? timeValueToHour(times[id]) : null;
    return custom !== null ? custom : (byId.get(id)?.hour ?? 12);
  };

  // ترتيب المحطات المختارة زمنيًا بحسب أوقاتها الفعلية (اليوم يبدأ من الفجر)
  const sortByTime = (ids: string[], times: Record<string, string> = customTimes) =>
    [...ids].sort((a, b) => hourToAngle(effectiveHour(a, times)) - hourToAngle(effectiveHour(b, times)));

  const toggleStation = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : sortByTime([...prev, id])));
  };

  // تحديد وقت محطة: يحرّك موضعها على القوس ويعيد ترتيب الشبكة والقائمة زمنيًا
  const setStationTime = (id: string, value: string) => {
    if (timeValueToHour(value) === null) return;
    const nextTimes = { ...customTimes, [id]: value };
    setCustomTimes(nextTimes);
    setSelectedIds((prev) => sortByTime(prev, nextTimes));
  };

  // إعادة وقت محطة واحدة للمعتاد/مواقيت الصلاة
  const resetStationTime = (id: string) => {
    const nextTimes = { ...customTimes };
    delete nextTimes[id];
    setCustomTimes(nextTimes);
    setSelectedIds((prev) => sortByTime(prev, nextTimes));
  };

  const resetAll = () => {
    setCustomTimes({});
    setSelectedIds(sortByTime(DEFAULT_STATION_IDS, {}));
  };

  const moveStation = (id: string, dir: -1 | 1) => {
    setSelectedIds((prev) => {
      const idx = prev.indexOf(id);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[next]] = [copy[next], copy[idx]];
      return copy;
    });
  };

  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    setSelectedIds((prev) => {
      const from = prev.indexOf(dragId);
      const to = prev.indexOf(targetId);
      if (from < 0 || to < 0) return prev;
      const copy = [...prev];
      copy.splice(from, 1);
      copy.splice(to, 0, dragId);
      return copy;
    });
    setDragId(null);
  };

  const groups = useMemo(() => {
    const map = new Map<string, DayStation[]>();
    catalog.forEach((s) => {
      if (!map.has(s.group)) map.set(s.group, []);
      map.get(s.group)!.push(s);
    });
    return [...map.entries()];
  }, [catalog]);

  const dateLabel = new Date(currentDate.replace(/-/g, '/')).toLocaleDateString('ar-EG', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  // حدود القوس: من الفجر إلى المغرب بمواقيت الصلاة المحفوظة
  const bounds = useMemo(() => {
    const { lat, lng, tzOffset, isEgyptianMethod } = getUserLocationAndMethod();
    const date = new Date(currentDate.replace(/-/g, '/'));
    const { rawTimes } = getPrayerTimesForDate(date, lat, lng, tzOffset, isEgyptianMethod);
    return { fajr: rawTimes.fajr, maghrib: rawTimes.maghrib };
  }, [currentDate]);

  const isNight = (hour: number) => {
    const h = ((hour % 24) + 24) % 24;
    return h >= bounds.maghrib - 0.01 || h < bounds.fajr - 0.6;
  };
  // القوس يقلب ليلًا بعد المغرب حتى الفجر، بمدارج الليل عليه
  const nightMode = isNight(nowHour);
  const arcStations = stations.filter((s) => isNight(s.hour) === nightMode);
  const arcStart = nightMode ? bounds.maghrib : bounds.fajr;
  const arcEnd = nightMode ? bounds.fajr + 24 : bounds.maghrib;

  // موضع المحطة على القوس: البداية يمينًا والنهاية يسارًا
  const arcPos = (hour: number, lift: number) => {
    let h = ((hour % 24) + 24) % 24;
    if (nightMode && h < bounds.fajr) h += 24;
    const span = Math.max(arcEnd - arcStart, 1);
    const frac = Math.min(Math.max((h - arcStart) / span, 0), 1);
    const angle = (8 + frac * 164) * (Math.PI / 180);
    const rx = 37 - lift;
    const ry = 66 - lift * 1.4;
    return {
      left: `${50 + rx * Math.cos(angle)}%`,
      top: `${86 - ry * Math.sin(angle)}%`,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      rx,
      ry,
      frac,
    };
  };

  return (
    <div className="relative bg-[#faf3e3] rounded-3xl p-4 sm:p-6 shadow-sm border border-amber-100 overflow-hidden" dir="rtl">
      <style>{`
        @keyframes awrad-check-pop { 0% { transform: scale(.3); opacity: 0; } 55% { transform: scale(1.15); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
        @keyframes awrad-check-draw { from { stroke-dashoffset: 60; } to { stroke-dashoffset: 0; } }
        @keyframes awrad-sun-pulse { 0% { box-shadow: 0 0 0 0 rgba(245,158,11,.55); } 100% { box-shadow: 0 0 0 16px rgba(245,158,11,0); } }
        .awrad-check-pop { animation: awrad-check-pop .55s cubic-bezier(.2,1.4,.4,1) both; }
        .awrad-check-draw { stroke-dasharray: 60; animation: awrad-check-draw .5s .25s ease-out both; }
        .awrad-sun-pulse { animation: awrad-sun-pulse 1.6s ease-out infinite; }
      `}</style>

      {/* العنوان وشريط التقدم */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-emerald-900 header-font">مدارج اليوم</h2>
          <p className="text-[11px] font-bold text-slate-500 mt-0.5 whitespace-nowrap">{dateLabel} · {nightMode ? 'قوس ليلك' : 'قوس يومك'}</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-black header-font whitespace-nowrap shrink-0 transition-all active:scale-95 ${editing ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white/70 text-amber-800 border-amber-300'}`}
        >
          {editing ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
          {editing ? 'تم' : 'عدّل الترتيب'}
        </button>
      </div>

      <div className="flex items-center gap-3 mt-4">
        <span className="text-sm font-black text-emerald-900 header-font whitespace-nowrap">
          أنجزت {doneCount} من {stations.length} مدرجًا
        </span>
        <div className="flex-1 h-2.5 rounded-full bg-emerald-900/10 overflow-hidden" dir="ltr">
          <div className="h-full rounded-full bg-emerald-700 transition-all duration-700" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-sm font-black text-slate-600 tabular-nums">{percent}%</span>
      </div>

      {/* قوس الشمس */}
      <div className="relative mx-auto mt-1 w-full max-w-[440px] aspect-[440/310] rounded-3xl overflow-hidden" style={{ background: nightMode ? 'linear-gradient(180deg,#131c4a 0%,#1d2a5e 60%,#2a3568 100%)' : 'linear-gradient(180deg,#fff7e0 0%,#fdeed3 55%,#fbe3c2 100%)' }}>
        <svg viewBox="0 0 440 310" className="absolute inset-0 w-full h-full" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <linearGradient id="awrad-arc-line" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor="#d9a441" />
              <stop offset="100%" stopColor="#e07b39" />
            </linearGradient>
          </defs>
          <path d="M 42 267 A 178 205 0 0 1 398 267" fill="none" stroke="url(#awrad-arc-line)" strokeWidth="3.5" strokeDasharray="1 8" strokeLinecap="round" opacity="0.85" />
          {nightMode && STARS.map((st, i) => (
            <circle key={i} cx={st.x * 440} cy={st.y * 240} r={st.r} fill="#fde68a" opacity={0.35 + (i % 5) * 0.13} />
          ))}
          <path d="M0 310 L0 282 Q110 252 220 276 T440 272 L440 310 Z" fill={nightMode ? '#233026' : '#7fae7a'} opacity="0.55" />
          <path d="M0 310 L0 294 Q130 268 250 290 T440 288 L440 310 Z" fill={nightMode ? '#16241a' : '#4c7a52'} opacity="0.8" />
        </svg>
        <span className={`absolute bottom-2 right-3 z-10 text-[10px] font-black header-font ${nightMode ? 'text-indigo-100/90' : 'text-emerald-950/80'}`}>{nightMode ? '🌇 المغرب' : '🌅 الشروق'}</span>
        <span className={`absolute bottom-2 left-3 z-10 text-[10px] font-black header-font ${nightMode ? 'text-indigo-100/90' : 'text-emerald-950/80'}`}>{nightMode ? 'الفجر 🌅' : 'الغروب 🌇'}</span>

        {arcStations.map((s, idx) => {
          const sorted = [...arcStations].sort((a, b) => arcPos(a.hour, 0).frac - arcPos(b.hour, 0).frac);
          const rank = sorted.findIndex((x) => x.id === s.id);
          const prev = sorted[rank - 1];
          const close = prev && Math.abs(arcPos(s.hour, 0).frac - arcPos(prev.hour, 0).frac) < 0.09;
          const lift = close && rank % 2 === 1 ? 8 : 0;
          const pos = arcPos(s.hour, lift);
          const isCurrent = currentStation?.id === s.id && !s.done;
          // العنوان بعيد عن نقطة القوس شعاعيًا للخارج، ومثبّت داخل الحواف حتى لا يُقص،
          // والمحطات المتقاربة تتناوب مسافة العنوان حتى لا تتزاحم
          const labelGap = (isCurrent ? 13 : 10.5) + (close && rank % 2 === 1 ? 3.5 : 0);
          // عند طرفي القوس يوضع العنوان فوق النقطة بدل خارجها حتى لا يُقص ولا يركب النقطة
          const atEdge = Math.abs(pos.cos) > 0.82;
          const labelLeft = nightMode && atEdge && rank === 0
            ? 76
            : atEdge
              ? Math.min(Math.max(50 + pos.rx * pos.cos, 12), 88)
              : Math.min(Math.max(50 + (pos.rx + labelGap) * pos.cos, 10), 90);
          const labelTop = nightMode && atEdge && rank === 0
            ? 80
            : atEdge
              ? Math.max(86 - pos.ry * pos.sin - (isCurrent ? 20 : 13), 5)
              : Math.min(Math.max(86 - (pos.ry + labelGap * 1.35) * pos.sin, 5), 82);
          return (
            <span key={s.id} className="contents">
              <span
                className={`absolute -translate-x-1/2 -translate-y-1/2 text-[11px] font-black header-font whitespace-nowrap pointer-events-none z-10 ${nightMode ? 'text-indigo-50' : s.done || isCurrent ? 'text-emerald-950' : 'text-slate-600'}`}
                style={{ left: `${labelLeft}%`, top: `${labelTop}%` }}
              >{s.short}</span>
            <button
              type="button"
              onClick={() => onOpenStation(s)}
              title={`${s.label} · ${s.timeLabel}${s.detail ? ` · ${s.detail}` : ''}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center active:scale-90 transition-transform z-10"
              style={{ left: pos.left, top: pos.top }}
            >
              <span className={`flex items-center justify-center rounded-full border-2 shadow ${
                s.done
                  ? 'w-8 h-8 bg-emerald-700 border-emerald-700 text-white'
                  : isCurrent
                    ? 'w-14 h-14 bg-gradient-to-br from-amber-300 to-orange-500 border-amber-100 text-white awrad-sun-pulse'
                    : 'w-8 h-8 bg-white/90 border-dashed border-slate-300 text-slate-400'
              }`}>
                {s.done ? <Check className="w-4.5 h-4.5" strokeWidth={3.5} />
                  : isCurrent ? (nightMode ? <Moon className="w-7 h-7" /> : <Sun className="w-7 h-7" />)
                  : <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />}
              </span>
            </button>
            </span>
          );
        })}
        {arcStations.length === 0 && (
          <p className={`absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-xs font-bold ${nightMode ? 'text-indigo-200' : 'text-slate-500'}`}>{nightMode ? 'لا مدارج ليلية بعد' : 'لا مدارج نهارية بعد'}</p>
        )}
      </div>

      {/* بطاقة المحطة الحالية */}
      {currentStation && (
        <div className="mt-1 bg-white rounded-3xl border-2 border-amber-200 p-3.5 flex items-center gap-3 shadow-sm">
          <div className="w-14 h-14 shrink-0 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-white shadow-md">
            {currentStation.done ? <Check className="w-7 h-7" strokeWidth={3} /> : nightMode ? <Moon className="w-7 h-7" /> : <Sun className="w-7 h-7" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-base font-black text-slate-800 header-font leading-snug">{currentStation.label}</div>
            <div className="text-xs font-bold text-slate-500">
              {currentStation.done ? 'تم تسجيلها اليوم' : 'وقتها الآن'} · {currentStation.timeLabel}
            </div>
            {currentStation.detail && (
              <div className="text-[11px] font-black text-emerald-700 mt-0.5">{currentStation.detail}</div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenStation(currentStation)}
            className="shrink-0 flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-black header-font text-sm px-4 py-3.5 rounded-2xl shadow-md active:scale-95 transition-all whitespace-nowrap"
          >
            <Check className="w-5 h-5" strokeWidth={3} />
            سجّل الآن
          </button>
        </div>
      )}

      {/* شبكة المحطات */}
      <h3 className="text-lg font-black text-emerald-900 header-font mt-5 mb-2.5">مدارج يومك كلها</h3>
      <div className="grid grid-cols-3 gap-2">
        {stations.map((s) => {
          const isCurrent = currentStation?.id === s.id && !s.done;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenStation(s)}
              className={`flex flex-col items-center justify-center gap-0.5 px-1.5 py-2.5 rounded-2xl border text-[11px] leading-snug font-black header-font transition-all active:scale-95 ${
                s.done
                  ? 'bg-emerald-100/80 border-emerald-100 text-emerald-800'
                  : isCurrent
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white/80 border-slate-100 text-slate-500'
              }`}
            >
              <span className="flex items-center justify-center gap-1">
                {s.done ? <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3.5} />
                  : isCurrent ? <Sun className="w-3.5 h-3.5 shrink-0" />
                  : <span className="w-2 h-2 rounded-full border-2 border-slate-300 shrink-0" />}
                <span>{s.label}</span>
              </span>
              <span className="text-[9px] font-bold opacity-70 tabular-nums">{s.timeLabel}</span>
              {s.detail && <span className="text-[9px] font-black leading-snug">{s.detail}</span>}
            </button>
          );
        })}
      </div>
      {stations.length === 0 && (
        <p className="text-center text-xs font-bold text-slate-500 py-4">
          لا مدارج بعد — اضغط «عدّل الترتيب» وأضف عباداتك إلى الدائرة.
        </p>
      )}

      {/* وضع التعديل: الترتيب والإضافة والإزالة */}
      {editing && (
        <div className="mt-5 bg-white rounded-3xl border border-slate-100 p-4 shadow-sm animate-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between mb-1">
            <h4 className="font-black text-slate-800 header-font">مدارجي بالترتيب</h4>
            <button type="button" onClick={resetAll} className="text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2.5 py-1">
              إعادة الافتراضي
            </button>
          </div>
          <p className="text-[11px] font-bold text-slate-400 mb-3">حدّد وقت كل مدرج فيتظبط موضعه على القوس وترتيبه، أو اسحبه من مقبضه وحرّكه بالأسهم، واضغط × لإزالته.</p>
          <ul className="space-y-1.5">
            {stations.map((s, idx) => (
              <li
                key={s.id}
                draggable
                onDragStart={() => setDragId(s.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => dropOn(s.id)}
                className={`p-2.5 rounded-2xl border ${dragId === s.id ? 'border-emerald-300 bg-emerald-50 opacity-70' : 'border-slate-100 bg-slate-50'}`}
              >
                <div className="flex items-center gap-2">
                  <GripVertical className="w-4 h-4 text-slate-300 shrink-0 cursor-grab" />
                  <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-700 text-white text-[11px] font-black flex items-center justify-center tabular-nums">{idx + 1}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-black text-slate-700 header-font leading-snug">{s.label}</span>
                    <span className="block text-[10px] font-bold text-slate-400">{s.group} · {s.timeLabel}{s.customTime ? ' · وقت محدد' : ''}</span>
                  </span>
                  <button type="button" onClick={() => moveStation(s.id, -1)} disabled={idx === 0} className="p-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-30" aria-label="تقديم"><ChevronUp className="w-3.5 h-3.5 text-slate-500" /></button>
                  <button type="button" onClick={() => moveStation(s.id, 1)} disabled={idx === stations.length - 1} className="p-1.5 bg-white border border-slate-200 rounded-lg disabled:opacity-30" aria-label="تأخير"><ChevronDown className="w-3.5 h-3.5 text-slate-500" /></button>
                  <button type="button" onClick={() => toggleStation(s.id)} className="p-1.5 bg-white border border-rose-100 rounded-lg text-rose-400" aria-label="إزالة"><X className="w-3.5 h-3.5" /></button>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-2 pr-8">
                  <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <label className="text-[11px] font-black text-slate-500 header-font whitespace-nowrap" htmlFor={`station-time-${s.id}`}>وقتها</label>
                  <input
                    id={`station-time-${s.id}`}
                    type="time"
                    dir="ltr"
                    value={hourToTimeValue(s.hour)}
                    onChange={(e) => setStationTime(s.id, e.target.value)}
                    className="bg-white border border-emerald-200 rounded-lg px-2 py-1 text-xs font-black text-emerald-900 tabular-nums outline-none focus:border-emerald-500"
                    aria-label={`وقت ${s.label}`}
                  />
                  {s.customTime ? (
                    <button type="button" onClick={() => resetStationTime(s.id)} className="flex items-center gap-1 text-[10px] font-black text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 whitespace-nowrap">
                      <RotateCcw className="w-3 h-3" />
                      الافتراضي {formatHour(s.defaultHour ?? s.hour)}
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">الوقت المعتاد</span>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <h4 className="font-black text-slate-800 header-font mt-5 mb-1">أضف من عبادات التسجيل</h4>
          <p className="text-[11px] font-bold text-slate-400 mb-3">كل عبادات صفحة التسجيل متاحة كمدارج — اضغط أي عبادة لإضافتها أو إزالتها.</p>
          {groups.map(([group, items]) => (
            <div key={group} className="mb-3">
              <div className="text-[11px] font-black text-slate-400 header-font mb-1.5">{group}</div>
              <div className="flex flex-wrap gap-1.5">
                {items.map((s) => {
                  const selected = selectedIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleStation(s.id)}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold header-font transition-all active:scale-95 ${selected ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-200 text-slate-500'}`}
                    >
                      {selected ? <Check className="w-3 h-3" strokeWidth={3.5} /> : <Plus className="w-3 h-3" />}
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* أنيميشن علامة الصح بعد التسجيل */}
      {celebration && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-emerald-950/45 backdrop-blur-[2px] pointer-events-none">
          <div className="awrad-check-pop w-28 h-28 rounded-full bg-emerald-600 border-4 border-amber-300 shadow-2xl flex items-center justify-center">
            <svg viewBox="0 0 52 52" className="w-16 h-16" fill="none">
              <path d="M14 27 L23 36 L39 17" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" className="awrad-check-draw" />
            </svg>
          </div>
          <div className="mt-4 text-white text-lg font-black header-font drop-shadow">أحسنت! تم تسجيل {celebration}</div>
        </div>
      )}
    </div>
  );
};

export default DayCircle;
