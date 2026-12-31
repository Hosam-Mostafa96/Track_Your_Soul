
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { computeAutoTarget } from './utils/autoTarget';
import { loadWeeklyGoalsConfig } from './utils/weeklyGoals';
import { 
  LayoutDashboard, 
  PenLine, 
  Timer as TimerIcon,
  NotebookPen,
  UserCircle,
  Medal,
  Sparkles,
  Bell,
  Info,
  Loader2,
  BarChart3,
  Library,
  Orbit,
  BookOpen,
  Send,
  Calendar,
  BookMarked,
  Lightbulb,
  Heart,
  ChevronLeft,
  ScrollText,
  Target,
  Shield,
  TrendingUp,
  CheckSquare,
  Users,
  LayoutGrid,
  ArrowRight
} from 'lucide-react';
import { format } from 'date-fns';
import { arSA as ar } from 'date-fns/locale';

import { DailyLog, PrayerName, TranquilityLevel, JihadFactor, AppWeights, User, Book } from './types';
import { calculateTotalScore, isSinOrAccountabilityActivity } from './utils/scoring';
import { ScoreSyncScheduler, ScoreSnapshot } from './utils/scoreSync';
import { computeStreakStats, getNewlyUnlockedBadges, BadgeDefinition } from './utils/badges';
import BadgeCelebrationModal from './components/BadgeCelebrationModal';
import { DAILY_BADGES, DailyBadgeInfo, getDailyBadgeStates } from './utils/dailyBadges';
import { DEFAULT_WEIGHTS, GOOGLE_STATS_API } from './constants';
import Dashboard from './components/Dashboard';
import DailyEntry from './DailyEntry';
import WorshipHistory from './components/WorshipHistory';
import WorshipGuide from './components/WorshipGuide';
import WorshipTimer from './components/WorshipTimer';
import Reflections from './components/Reflections';
import UserProfile from './components/UserProfile';
import Leaderboard from './components/Leaderboard';
import ContactUs from './components/ContactUs';
import Onboarding from './components/Onboarding';
import Statistics from './components/Statistics';
import BookLibrary from './components/BookLibrary';
import Subha from './components/Subha';
import QuranPage from './components/QuranPage';
import SahabaPage from './components/SahabaPage';
import MorePage from './components/MorePage';
import Notifications from './components/Notifications';
import HeartTazkiya from './components/HeartTazkiya';
import AthkarRead from './components/AthkarRead';
import FortyChallenge from './components/FortyChallenge';
import { FortressOfFaith } from './components/FortressOfFaith';
import { CurrentWeekEvaluationModal } from './components/CurrentWeekEvaluationModal';
import { WeeklyCardModal } from './components/WeeklyCardModal';
import { useScheduledReminders } from './hooks/useScheduledReminders';
import { InAppReminderBanner } from './components/InAppReminderBanner';
import { QuranHifzRepetitionTracker } from './components/QuranHifzRepetitionTracker';
import { WorshipMindCorrelation } from './components/WorshipMindCorrelation';
import { KaffarahSystem } from './components/KaffarahSystem';
import DailyTasksPlanner from './components/DailyTasksPlanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { getIslamicDateString, isCurrentIslamicNight } from './utils/prayerTimes';
import { AccentColorId, applyAccentColor, getStoredAccentColor } from './utils/accentTheme';
import { getUnreadChangelogCount, markAllChangelogAsSeen } from './data/changelog';
import WelcomeTour, { isWelcomePending, markWelcomePending, clearWelcomePending } from './components/WelcomeTour';
import { countUnreadNotifications } from './utils/sahaba';
import { AppearanceSettings, applyAppearance, loadAppearance } from './utils/appearance';

const INITIAL_LOG = (date: string): DailyLog => ({
  date,
  prayers: {
    [PrayerName.MAGHRIB]: { performed: false, inCongregation: false, tranquility: TranquilityLevel.MINIMUM, internalSunnahPackage: 'excellent', surroundingSunnahIds: [] },
    [PrayerName.ISHA]: { performed: false, inCongregation: false, tranquility: TranquilityLevel.MINIMUM, internalSunnahPackage: 'excellent', surroundingSunnahIds: [] },
    [PrayerName.FAJR]: { performed: false, inCongregation: false, tranquility: TranquilityLevel.MINIMUM, internalSunnahPackage: 'excellent', surroundingSunnahIds: [] },
    [PrayerName.DHUHR]: { performed: false, inCongregation: false, tranquility: TranquilityLevel.MINIMUM, internalSunnahPackage: 'excellent', surroundingSunnahIds: [] },
    [PrayerName.ASR]: { performed: false, inCongregation: false, tranquility: TranquilityLevel.MINIMUM, internalSunnahPackage: 'excellent', surroundingSunnahIds: [] },
  },
  quran: { hifzRub: 0, revisionRub: 0, todayPortion: '', tasksCompleted: [], khatmaNumber: 1, surahName: '' },
  knowledge: { shariDuration: 0, readingDuration: 0, readingPages: 0, audioDuration: 0 },
  athkar: {
    checklists: { morning: false, evening: false, sleep: false, travel: false },
    counters: { salawat: 0, hawqalah: 0, tahlil: 0, baqiyat: 0, istighfar: 0 }
  },
  nawafil: {
    duhaDuration: 0, witrDuration: 0, qiyamDuration: 0, fasting: false, custom: []
  },
  sleep: { sessions: [] },
  heartStates: {
    deeds: { sincerity: [], reliance: [], patience: [], gratitude: [], love: [] },
    diseases: { pride: [], envy: [], showingOff: [], malice: [] }
  },
  mood: 3,
  customSunnahIds: [],
  duaIdsCompleted: [],
  jihadFactor: JihadFactor.NORMAL,
  hasBurden: false,
  isRepented: false,
  isSupplicatingAloud: false,
  notes: '',
  reflections: [],
  tadabburNotes: []
});

// ذاكرة دائمة للاحتفالات التي ظهرت: كل وسام يُحتفل به مرة واحدة فقط (والوسام اليومي وبلوغ الهدف مرة في اليوم)
const CELEBRATIONS_KEY = 'worship_celebrations_seen';
// يرجع true إذا لم يُحتفل بهذا المفتاح من قبل، ويسجله فورًا
const markCelebrationSeen = (key: string): boolean => {
  try {
    const raw = localStorage.getItem(CELEBRATIONS_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (list.includes(key)) return false;
    list.push(key);
    localStorage.setItem(CELEBRATIONS_KEY, JSON.stringify(list.slice(-300)));
    return true;
  } catch (e) {
    return true;
  }
};

const App: React.FC = () => {
  type Tab = 'dashboard' | 'tasks' | 'fortress' | 'entry' | 'athkar' | 'forty' | 'heart' | 'leaderboard' | 'timer' | 'subha' | 'quran' | 'sahaba' | 'library' | 'stats' | 'notes' | 'profile' | 'history' | 'contact' | 'guide' | 'notifications' | 'more';
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [logs, setLogs] = useState<Record<string, DailyLog>>({});

  // احتفالات الإنجاز: وسام جديد أو بلوغ الهدف اليومي — تظهر فور التسجيل في نفس الصفحة
  const [badgeCelebration, setBadgeCelebration] = useState<BadgeDefinition | null>(null);
  const [targetCelebration, setTargetCelebration] = useState(false);
  const [dailyBadgeCelebration, setDailyBadgeCelebration] = useState<DailyBadgeInfo | null>(null);
  const prevDailyBadgesRef = useRef<{ date: string; states: Record<string, boolean> } | null>(null);
  const prevStreakRef = useRef<number | null>(null);
  const prevDayScoreRef = useRef<{ date: string; score: number } | null>(null);
  // لا نرصد الأوسمة إلا بعد تحميل السجل من الجهاز، حتى لا يُحسب التحميل نفسه كفتح وسام جديد
  const [logsHydrated, setLogsHydrated] = useState(false);
  const [books, setBooks] = useState<Book[]>([]);
  const [currentDate, setCurrentDate] = useState(getIslamicDateString());
  const [manualTarget, setTargetScore] = useState(13500);
  const [targetMode, setTargetMode] = useState<'manual' | 'auto'>('manual');
  const [goalsVersion, setGoalsVersion] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [weights, setWeights] = useState<AppWeights>(DEFAULT_WEIGHTS);
  useEffect(() => {
    const bump = () => setGoalsVersion(v => v + 1);
    window.addEventListener('weekly-goals-updated', bump);
    return () => window.removeEventListener('weekly-goals-updated', bump);
  }, []);
  const autoTarget = useMemo(() => computeAutoTarget(loadWeeklyGoalsConfig(), weights), [weights, goalsVersion]);
  const targetScore = targetMode === 'auto' && autoTarget.total > 0 ? autoTarget.total : manualTarget;
  const [isGlobalSyncEnabled, setIsGlobalSyncEnabled] = useState(true);
  const [isAppReady, setIsAppReady] = useState(false);
  const [hasNewNotifications, setHasNewNotifications] = useState(false);
  const [sahabaUnread, setSahabaUnread] = useState(0);
  const [showWelcomeTour, setShowWelcomeTour] = useState<boolean>(() => isWelcomePending());
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [lastCloudSync, setLastCloudSync] = useState<string | null>(localStorage.getItem('last_cloud_sync_time'));
  const [showWeekEvalModal, setShowWeekEvalModal] = useState(false);
  const [weekEvalInitialTab, setWeekEvalInitialTab] = useState<'general' | 'custom_goals'>('custom_goals');
  const [showWeeklyShareModal, setShowWeeklyShareModal] = useState(false);
  const [showHifzTracker, setShowHifzTracker] = useState(false);
  const [showWorshipMindCorrelation, setShowWorshipMindCorrelation] = useState(false);
  const [showKaffarahModal, setShowKaffarahModal] = useState(false);
  const [accentColor, setAccentColor] = useState<AccentColorId>(() => getStoredAccentColor());
  const [appearance, setAppearance] = useState<AppearanceSettings>(() => loadAppearance());
  const [unreadUpdatesCount, setUnreadUpdatesCount] = useState<number>(() => getUnreadChangelogCount());
  const [notificationsInitialTab, setNotificationsInitialTab] = useState<'reminders' | 'sahaba' | 'changelog'>(() =>
    getUnreadChangelogCount() > 0 ? 'changelog' : 'reminders'
  );

  useEffect(() => {
    applyAccentColor(accentColor, true);
  }, [accentColor]);

  useEffect(() => {
    applyAppearance(appearance);
    if (appearance.theme !== 'auto') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyAppearance(appearance, false);
    media.addEventListener?.('change', onChange);
    return () => media.removeEventListener?.('change', onChange);
  }, [appearance]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Scheduled Daily Reminders System
  const scheduledReminders = useScheduledReminders();

  useEffect(() => {
    if (scheduledReminders.lastTriggeredItem && activeTab !== 'notifications') {
      setHasNewNotifications(true);
    }
  }, [scheduledReminders.lastTriggeredItem, activeTab]);

  // عدّاد تفاعلات صحبة غير المقروءة، عشان نقطة الجرس.
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const count = await countUnreadNotifications();
      if (active) setSahabaUnread(count);
    };
    void refresh();
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [activeTab]);

  // مراقبة بداية اليوم الشرعي الجديد مع أذان المغرب وتحديث التاريخ تلقائياً
  useEffect(() => {
    const checkIslamicDayShift = () => {
      const activeIslamicToday = getIslamicDateString();
      setCurrentDate(prevDate => {
        const prevCalculatedToday = getIslamicDateString(new Date(Date.now() - 60000));
        if (prevDate === prevCalculatedToday && prevDate !== activeIslamicToday) {
          return activeIslamicToday;
        }
        return prevDate;
      });
    };

    const interval = setInterval(checkIslamicDayShift, 30000);
    return () => clearInterval(interval);
  }, []);

  // Timer State
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState('shariDuration');
  const [timerMode, setTimerMode] = useState<'stopwatch' | 'pomodoro'>('stopwatch');
  const [pomodoroGoal, setPomodoroGoal] = useState(1500);

  // حالة ملء الشاشة للمصحف الشريف لإخفاء التاب والأشرطة السفلية والعلوية
  const [isMushafFullScreen, setIsMushafFullScreen] = useState(false);

  useEffect(() => {
    if (activeTab !== 'quran') {
      setIsMushafFullScreen(false);
    }
  }, [activeTab]);

  const syncTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let interval: number | null = null;
    if (isTimerRunning) {
      interval = window.setInterval(() => {
        setTimerSeconds(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning]);

  useEffect(() => {
    const safeLoad = (key: string, fallback: any) => {
      try {
        const item = localStorage.getItem(key);
        return item ? JSON.parse(item) : fallback;
      } catch (e) { return fallback; }
    };
    setLogs(safeLoad('worship_logs', {}));
    setLogsHydrated(true);
    setBooks(safeLoad('worship_books', []));
    setTargetScore(safeLoad('worship_target', 13500));
    setTargetMode(localStorage.getItem('worship_target_mode') === 'auto' ? 'auto' : 'manual');
    setUser(safeLoad('worship_user', null));
    setIsGlobalSyncEnabled(safeLoad('worship_global_sync', true));
    const loadedWeights = safeLoad('worship_weights', {});
    const mergedWeights: AppWeights = {
      ...DEFAULT_WEIGHTS,
      ...loadedWeights,
      surroundingSunnahs: {
        ...DEFAULT_WEIGHTS.surroundingSunnahs,
        ...(loadedWeights?.surroundingSunnahs || {})
      },
      sinPenalties: {
        ...(DEFAULT_WEIGHTS.sinPenalties || {}),
        ...(loadedWeights?.sinPenalties || {})
      }
    };
    setWeights(mergedWeights);
    setIsAppReady(true);
  }, []);

  const booksRef = useRef(books);
  booksRef.current = books;
  const logsRef = useRef(logs);
  logsRef.current = logs;
  const userRef = useRef(user);
  userRef.current = user;
  const syncEnabledRef = useRef(isGlobalSyncEnabled);
  syncEnabledRef.current = isGlobalSyncEnabled;

  // مزامنة موثوقة مع Google Sheets: طابور محفوظ على الجهاز يُرسل فورًا تقريبًا،
  // ويُفرَّغ عند إخفاء الصفحة/إغلاقها، ويُعاد تلقائيًا عند عودة الاتصال أو فشل الإرسال.
  // قبل هذا كان الإرسال مؤجلًا ثانيتين بلا أي تفريغ أو إعادة، فكان إغلاق الهاتف
  // أو تبديل التطبيق أو انقطاع لحظي يضيّع تحديث الشيت حتى نشاط تالٍ.
  const [syncStatus, setSyncStatus] = useState<'idle' | 'pending' | 'syncing' | 'error'>(() =>
    localStorage.getItem('worship_sync_pending') === '1' ? 'pending' : 'idle'
  );
  const pendingSyncRef = useRef<{ logs: any; books: any; force: boolean; activityLabel?: string; activityType?: string; seq: number } | null>(null);
  const syncSeqRef = useRef(0);
  const syncInFlightRef = useRef(false);
  const syncRetryRef = useRef<number | null>(null);

  const markSyncPending = (pending: boolean) => {
    try {
      if (pending) localStorage.setItem('worship_sync_pending', '1');
      else localStorage.removeItem('worship_sync_pending');
    } catch (e) {}
  };

  const buildSyncPayload = (item: NonNullable<typeof pendingSyncRef.current>) => {
    const currentUser = userRef.current;
    const safeActivityLabel = isSinOrAccountabilityActivity(item.activityLabel, item.activityType) ? undefined : item.activityLabel;
    const safeActivityType = isSinOrAccountabilityActivity(item.activityLabel, item.activityType) ? undefined : item.activityType;
    return {
      action: 'syncLogs',
      email: (currentUser?.email || '').toLowerCase().trim(),
      name: currentUser?.name,
      logs: JSON.stringify(item.logs),
      books: JSON.stringify(item.books),
      activityLabel: safeActivityLabel,
      activityType: safeActivityType,
      timestamp: new Date().toLocaleString('ar-EG'),
      forceUpdate: item.force
    };
  };

  const flushSyncRef = useRef<() => Promise<boolean>>(async () => false);
  const flushSync = async (): Promise<boolean> => {
    const item = pendingSyncRef.current;
    if (!item) return true;
    if (!userRef.current?.email || !syncEnabledRef.current) return false;
    if (!navigator.onLine) { setSyncStatus('pending'); return false; }
    if (syncInFlightRef.current) return false;
    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    try {
      const body = JSON.stringify(buildSyncPayload(item));
      // حد keepalive في المتصفح ~64KB: الحمولة تحمل كل السجلات والكتب فتتجاوزه
      // عادة، وkeepalive معها يجعل fetch يفشل فورًا قبل الإرسال أصلًا.
      // نفعّله فقط للحمولات الصغيرة، والكبيرة تُرسل عاديًا مع إعادة المحاولة.
      const res = await fetch(GOOGLE_STATS_API, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body,
        keepalive: new Blob([body]).size < 60000
      });
      if (!res.ok) throw new Error('sync http ' + res.status);
      // Apps Script يرد 200 حتى عند الخطأ مع {error: ...} فلا نعدّها نجاحًا
      const data = await res.json().catch(() => null);
      if (data && data.error) throw new Error('sync script error: ' + data.error);
      const now = new Date().toISOString();
      setLastCloudSync(now);
      try { localStorage.setItem('last_cloud_sync_time', now); } catch (e) {}
      if (pendingSyncRef.current && pendingSyncRef.current.seq === item.seq) {
        pendingSyncRef.current = null;
        markSyncPending(false);
        setSyncStatus('idle');
      } else {
        // وصل نشاط أحدث أثناء الإرسال: أرسله فورًا بدل انتظار مؤقته
        setSyncStatus('pending');
        syncInFlightRef.current = false;
        return flushSyncRef.current();
      }
      return true;
    } catch (e) {
      console.error('Sync failed, will retry', e);
      markSyncPending(true);
      setSyncStatus('error');
      if (syncRetryRef.current) clearTimeout(syncRetryRef.current);
      syncRetryRef.current = window.setTimeout(() => { void flushSyncRef.current(); }, 20000);
      return false;
    } finally {
      syncInFlightRef.current = false;
    }
  };
  flushSyncRef.current = flushSync;

  const queueSync = (currentLogs: any, currentBooks: any, force = false, activityLabel?: string, activityType?: string, immediate = false) => {
    if (!syncEnabledRef.current) return;
    syncSeqRef.current += 1;
    pendingSyncRef.current = { logs: currentLogs, books: currentBooks, force, activityLabel, activityType, seq: syncSeqRef.current };
    markSyncPending(true);
    setSyncStatus((prev) => (prev === 'syncing' ? prev : 'pending'));
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    if (immediate) {
      void flushSyncRef.current();
    } else {
      // تأجيل قصير فقط لتجميع النقرات المتتالية على العدّادات
      syncTimeoutRef.current = window.setTimeout(() => { void flushSyncRef.current(); }, 800);
    }
  };
  const queueSyncRef = useRef(queueSync);
  queueSyncRef.current = queueSync;

  const syncToCloud = async (currentLogs: any, currentBooks: any, force = false, activityLabel?: string, activityType?: string) => {
    queueSync(currentLogs, currentBooks, force, activityLabel, activityType, true);
    return flushSyncRef.current();
  };

  // تفريغ فوري عند إخفاء الصفحة أو إغلاقها، وإعادة عند عودة الاتصال أو الرجوع للتطبيق.
  useEffect(() => {
    const flushOnHide = () => {
      const item = pendingSyncRef.current;
      if (!item || !userRef.current?.email || !syncEnabledRef.current) return;
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      // sendBeacon ينجو من إغلاق الصفحة على الهاتف، لكن له حد حجم؛
      // إن تجاوزه الحجم نبدأ fetch عاديًا فورًا بدل انتظار المؤقت.
      try {
        const body = JSON.stringify(buildSyncPayload(item));
        if (body.length < 60000 && navigator.sendBeacon) {
          const sent = navigator.sendBeacon(GOOGLE_STATS_API, new Blob([body], { type: 'text/plain;charset=utf-8' }));
          if (sent) {
            // لا نعرف نتيجة beacon يقينًا: نبقي علامة الانتظار ليعاد إرسال
            // السجلات عند الفتح التالي، لكن بلا عنوان نشاط حتى لا يتكرر في الشيت.
            pendingSyncRef.current = { ...item, activityLabel: undefined, activityType: undefined };
            markSyncPending(true);
            return;
          }
        }
      } catch (e) {}
      void flushSyncRef.current();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushOnHide();
      else if (pendingSyncRef.current || localStorage.getItem('worship_sync_pending') === '1') {
        if (!pendingSyncRef.current) {
          queueSyncRef.current(logsRef.current, booksRef.current, false, undefined, undefined, true);
        } else {
          void flushSyncRef.current();
        }
      }
    };
    const onOnline = () => {
      if (!pendingSyncRef.current && localStorage.getItem('worship_sync_pending') === '1') {
        queueSyncRef.current(logsRef.current, booksRef.current, false, undefined, undefined, true);
      } else {
        void flushSyncRef.current();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushOnHide);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushOnHide);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // عند فتح التطبيق: إن بقيت مزامنة معلقة من جلسة سابقة أرسل أحدث نسخة محفوظة.
  useEffect(() => {
    if (!isAppReady || !user?.email || !isGlobalSyncEnabled) return;
    if (localStorage.getItem('worship_sync_pending') === '1' && !pendingSyncRef.current) {
      queueSyncRef.current(logsRef.current, booksRef.current, false, undefined, undefined, true);
    }
  }, [isAppReady, user?.email, isGlobalSyncEnabled]);

  const updateLog = useCallback((updated: DailyLog, activityLabel?: string, activityType?: string) => {
    // حجب أي نشاط متعلق بالذنوب أو محاسبة النفس عن النشر في السحابة
    const safeActivityLabel = isSinOrAccountabilityActivity(activityLabel, activityType) ? undefined : activityLabel;
    const safeActivityType = isSinOrAccountabilityActivity(activityLabel, activityType) ? undefined : activityType;

    setLogs((prevLogs) => {
      const newLogs = { ...prevLogs, [updated.date]: updated };
      try {
        localStorage.setItem('worship_logs', JSON.stringify(newLogs));
      } catch (e) {}
      queueSyncRef.current(newLogs, booksRef.current, false, safeActivityLabel, safeActivityType);
      return newLogs;
    });
  }, []);

  // رصد فتح وسام جديد فور تحديث السجل — الاحتفال يظهر مكان المستخدم (صفحة التسجيل)
  useEffect(() => {
    if (!logsHydrated) return;
    const stats = computeStreakStats(logs, weights);
    if (prevStreakRef.current !== null && stats.maxConsecutive > prevStreakRef.current) {
      const newlyUnlocked = getNewlyUnlockedBadges(prevStreakRef.current, stats.maxConsecutive);
      const unseen = newlyUnlocked.filter(b => markCelebrationSeen('streak:' + b.id));
      if (unseen.length > 0) {
        setBadgeCelebration(unseen[unseen.length - 1]);
      }
    }
    prevStreakRef.current = stats.maxConsecutive;
  }, [logs, weights, logsHydrated]);

  // رصد تفعّل وسام من «أوسمة الأبرار اليوم» فور التسجيل — الاحتفال في نفس الصفحة
  useEffect(() => {
    if (!logsHydrated) return;
    const states = getDailyBadgeStates(logs[currentDate]);
    const prev = prevDailyBadgesRef.current;
    if (prev && prev.date === currentDate) {
      const unlocked = DAILY_BADGES.find(b => states[b.id] && !prev.states[b.id] && markCelebrationSeen('daily:' + currentDate + ':' + b.id));
      if (unlocked) setDailyBadgeCelebration(unlocked);
    }
    prevDailyBadgesRef.current = { date: currentDate, states };
  }, [logs, currentDate, logsHydrated]);

  // رصد بلوغ الهدف اليومي لأول مرة في اليوم المعروض
  useEffect(() => {
    if (!logsHydrated) return;
    const dayScore = calculateTotalScore(logs[currentDate], weights);
    const prev = prevDayScoreRef.current;
    if (prev && prev.date === currentDate && prev.score < targetScore && dayScore >= targetScore && markCelebrationSeen('target:' + currentDate)) {
      setTargetCelebration(true);
    }
    prevDayScoreRef.current = { date: currentDate, score: dayScore };
  }, [logs, currentDate, weights, targetScore, logsHydrated]);

  const handleAddBook = (title: string, totalPages: number) => {
    const newBook: Book = {
      id: 'book_' + Date.now(),
      title,
      totalPages,
      currentPages: 0,
      startDate: new Date().toISOString(),
      isFinished: false
    };
    const newBooks = [...books, newBook];
    setBooks(newBooks);
    localStorage.setItem('worship_books', JSON.stringify(newBooks));
    syncToCloud(logs, newBooks, false, `بدأ قراءة كتاب جديد: ${title}`, 'knowledge');
  };

  const handleDeleteBook = (id: string) => {
    const newBooks = books.filter(b => b.id !== id);
    setBooks(newBooks);
    localStorage.setItem('worship_books', JSON.stringify(newBooks));
    syncToCloud(logs, newBooks);
  };

  const handleUpdateBookProgress = (book: Book, pagesReadToday: number) => {
    const newBooks = books.map(b => {
      if (b.id === book.id) {
        const nextPages = Math.min(b.totalPages, b.currentPages + pagesReadToday);
        const isFinished = nextPages === b.totalPages;
        return { 
          ...b, 
          currentPages: nextPages, 
          isFinished, 
          finishDate: isFinished ? new Date().toISOString() : b.finishDate 
        };
      }
      return b;
    });
    setBooks(newBooks);
    localStorage.setItem('worship_books', JSON.stringify(newBooks));

    const logDate = getIslamicDateString();
    const currentLog = logs[logDate] || INITIAL_LOG(logDate);
    const updatedLog = {
      ...currentLog,
      knowledge: {
        ...currentLog.knowledge,
        readingPages: (currentLog.knowledge.readingPages || 0) + pagesReadToday
      }
    };
    updateLog(updatedLog, `قرأ ${pagesReadToday} صفحة من كتاب: ${book.title}`, 'knowledge');
  };

  const currentLog = logs[currentDate] || INITIAL_LOG(currentDate);
  const todayScore = calculateTotalScore(currentLog, weights);

  // نقاط المتصدرين تُحدَّث في الشيت تلقائيًا عند تغيّر درجة اليوم، دون حاجة
  // لدخول صفحة المنافسة. قبل هذا لم تُكتب النقاط إلا من داخل الصفحة نفسها
  // (طلب getStats عند فتحها)، فمن سجّل ولم يدخلها غابت درجته الحقيقية عن
  // الترتيب. نعيد استخدام الطلب نفسه الذي يكتب النقاط ويرد بالقائمة، مجمّعًا
  // بمهلة قصيرة وحد أدنى بين الإرسالات حتى لا نغرق Apps Script، وbeacon عند
  // إخفاء الصفحة حتى تصل آخر درجة ولو أُغلق التطبيق فور التسجيل.
  const scoreSyncRef = useRef<ScoreSyncScheduler | null>(null);
  if (scoreSyncRef.current === null) {
    const buildScorePayload = (snapshot: ScoreSnapshot) => JSON.stringify({
      action: 'getStats',
      email: snapshot.email.toLowerCase().trim(),
      score: snapshot.score,
      name: snapshot.name.trim()
    });
    scoreSyncRef.current = new ScoreSyncScheduler({
      initialSentKey: (() => { try { return localStorage.getItem('worship_score_sent_key') || ''; } catch (e) { return ''; } })(),
      onSent: (key) => { try { localStorage.setItem('worship_score_sent_key', key); } catch (e) {} },
      send: async (snapshot) => {
        if (!navigator.onLine) return false;
        try {
          const res = await fetch(GOOGLE_STATS_API, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: buildScorePayload(snapshot)
          });
          if (!res.ok) return false;
          // Apps Script يرد 200 حتى عند الخطأ مع {error: ...}
          const data = await res.json().catch(() => null);
          return !(data && data.error);
        } catch (e) {
          return false;
        }
      }
    });
    // إرسال آخر درجة عند إخفاء الصفحة/إغلاقها، واستئناف المعلّق عند الرجوع
    const scheduler = scoreSyncRef.current;
    const flushScoreOnHide = () => {
      scheduler.flushBeacon((snapshot) => {
        if (!navigator.sendBeacon) return false;
        return navigator.sendBeacon(
          GOOGLE_STATS_API,
          new Blob([buildScorePayload(snapshot)], { type: 'text/plain;charset=utf-8' })
        );
      });
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushScoreOnHide();
      else scheduler.resume();
    });
    window.addEventListener('pagehide', flushScoreOnHide);
    window.addEventListener('online', () => scheduler.resume());
  }
  useEffect(() => {
    // أثناء تشغيل المؤقّت يرسل هو درجته الحيّة بنفسه، فلا نزاحمه بدرجة أقل
    if (!logsHydrated || !user?.email || !isGlobalSyncEnabled || isTimerRunning) {
      scoreSyncRef.current?.notify(null);
      return;
    }
    scoreSyncRef.current?.notify({
      email: user.email,
      name: user.name || '',
      date: currentDate,
      score: todayScore
    });
  }, [logsHydrated, user?.email, user?.name, isGlobalSyncEnabled, isTimerRunning, currentDate, todayScore]);

  const hijriDate = useMemo(() => {
    try {
      const formatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
      const targetDate = new Date(currentDate.replace(/-/g, '/'));
      const parts = formatter.formatToParts(targetDate);
      let d = '', m = '', y = '';
      parts.forEach(p => { 
        if (p.type === 'day') d = p.value; 
        if (p.type === 'month') m = p.value; 
        if (p.type === 'year') y = p.value;
      });
      return `${d} ${m} ${y || '1448'}هـ`;
    } catch (e) {
      return '1448هـ';
    }
  }, [currentDate]);

  // حساب إحصائية الأسبوع الحالي (يبدأ الأحد وينتهي السبت) ويتجدد تلقائياً كل أول أسبوع
  const currentWeekStats = useMemo(() => {
    const refDate = new Date(currentDate.replace(/-/g, '/'));
    const dayOfWeek = refDate.getDay(); // 0: Sunday, 1: Monday, ..., 6: Saturday

    // الأحد هو بداية الأسبوع
    const sunday = new Date(refDate);
    sunday.setDate(refDate.getDate() - dayOfWeek);
    sunday.setHours(0, 0, 0, 0);

    let cumulativeScore = 0;
    const daysElapsed = dayOfWeek + 1; // الأيام المنقضية في الأسبوع حتى اليوم

    for (let i = 0; i < daysElapsed; i++) {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      const dStr = format(d, 'yyyy-MM-dd');
      const dayLog = logs[dStr];
      if (dayLog) {
        cumulativeScore += calculateTotalScore(dayLog, weights);
      }
    }

    const cumulativeTarget = daysElapsed * targetScore;
    const cumulativePercentage = cumulativeTarget > 0
      ? Math.round((cumulativeScore / cumulativeTarget) * 100)
      : 0;

    return {
      cumulativeScore,
      cumulativeTarget,
      cumulativePercentage,
      daysElapsed
    };
  }, [currentDate, logs, weights, targetScore]);

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return (
        <Dashboard 
          log={currentLog} 
          logs={logs} 
          weights={weights} 
          user={user} 
          onDateChange={setCurrentDate} 
          targetScore={targetScore} 
          onTargetChange={(val) => { setTargetScore(val); localStorage.setItem('worship_target', val.toString()); setTargetMode('manual'); localStorage.setItem('worship_target_mode', 'manual'); }} 
          targetMode={targetMode}
          autoTarget={autoTarget}
          onTargetModeChange={(m) => { setTargetMode(m); localStorage.setItem('worship_target_mode', m); }}
          manualTarget={manualTarget}

          onOpenSettings={() => setActiveTab('profile')} 
          books={books} 
          onUpdateBook={handleUpdateBookProgress} 
          onSwitchTab={setActiveTab} 
          installPrompt={deferredPrompt} 
          onClearInstallPrompt={() => setDeferredPrompt(null)} 
          onUpdateLog={updateLog} 
          onOpenWeeklyEvaluation={(tab) => { setWeekEvalInitialTab(tab || 'custom_goals'); setShowWeekEvalModal(true); }}
          onOpenHifzTracker={() => setShowHifzTracker(true)}
          onOpenWorshipMind={() => setShowWorshipMindCorrelation(true)}
          onOpenKaffarah={() => setShowKaffarahModal(true)}
        />
      );
      case 'tasks': return (
        <DailyTasksPlanner
          currentDate={currentDate}
          onNavigateTab={(tab) => setActiveTab(tab as any)}
        />
      );
      case 'entry': return <DailyEntry log={currentLog} onUpdate={updateLog} weights={weights} onUpdateWeights={setWeights} currentDate={currentDate} onDateChange={setCurrentDate} onSwitchTab={setActiveTab} />;
      case 'heart': return <HeartTazkiya log={currentLog} onUpdate={updateLog} />;
      case 'leaderboard': return <Leaderboard user={user} currentScore={todayScore} isSync={isGlobalSyncEnabled} onNavigateTab={(tab) => setActiveTab(tab as any)} />;
      case 'timer': return (
        <WorshipTimer 
          isSync={isGlobalSyncEnabled} 
          seconds={timerSeconds} 
          isRunning={isTimerRunning} 
          selectedActivity={selectedActivity} 
          onToggle={() => setIsTimerRunning(!isTimerRunning)} 
          onReset={() => { setTimerSeconds(0); setIsTimerRunning(false); }} 
          onActivityChange={setSelectedActivity} 
          onApplyTime={(field, mins) => { 
            const updated = { 
              ...currentLog, 
              knowledge: { 
                ...currentLog.knowledge, 
                [field]: ((currentLog.knowledge as any)[field] || 0) + mins 
              } 
            }; 
            updateLog(updated, `أتمَّ ${mins} دقيقة في ${field === 'shariDuration' ? 'طلب العلم الشرعي' : field === 'readingDuration' ? 'القراءة العامة' : field === 'audioDuration' ? 'سماع أو بودكاست' : 'العبادة'}`, 'knowledge'); 
          }} 
          userEmail={user?.email} 
          userName={user?.name} 
          currentScore={todayScore} 
          timerMode={timerMode} 
          onTimerModeChange={setTimerMode} 
          pomodoroGoal={pomodoroGoal} 
          onPomodoroGoalChange={setPomodoroGoal} 
        />
      );
      case 'subha': return <Subha log={currentLog} onUpdateLog={updateLog} />;
      case 'athkar': return <AthkarRead log={currentLog} onUpdateLog={updateLog} />;
      case 'forty': return <FortyChallenge />;
      case 'fortress': return <FortressOfFaith log={currentLog} onSwitchTab={setActiveTab} user={user} onUpdateLog={updateLog} />;
      case 'quran': return (
        <QuranPage 
          log={currentLog} 
          logs={logs} 
          plan="new_1" 
          onUpdatePlan={() => {}} 
          onUpdateLog={updateLog}
          onFullScreenChange={setIsMushafFullScreen}
        />
      );
      case 'sahaba': return <SahabaPage user={user} />;
      case 'library': return <BookLibrary books={books} onAddBook={handleAddBook} onDeleteBook={handleDeleteBook} onUpdateProgress={(id, pages) => { const b = books.find(x => x.id === id); if(b) handleUpdateBookProgress(b, pages); }} />;
      case 'stats': return <Statistics user={user} logs={logs} weights={weights} books={books} lastSyncTime={lastCloudSync} onManualSync={(f) => syncToCloud(logs, books, f)} />;
      case 'notes': return <Reflections log={currentLog} onUpdate={updateLog} />;
      case 'profile': return <UserProfile user={user} weights={weights} logs={logs} isGlobalSync={isGlobalSyncEnabled} onToggleSync={setIsGlobalSyncEnabled} syncStatus={syncStatus} lastCloudSync={lastCloudSync} onUpdateUser={(updatedUser) => { setUser(updatedUser); if (updatedUser) { localStorage.setItem('worship_user', JSON.stringify(updatedUser)); } else { localStorage.removeItem('worship_user'); } }} onUpdateWeights={setWeights} installPrompt={deferredPrompt} onClearInstallPrompt={() => setDeferredPrompt(null)} onOpenReminders={() => { setNotificationsInitialTab('reminders'); setActiveTab('notifications'); }} accentColor={accentColor} onChangeAccentColor={setAccentColor} />;
      case 'history': return <WorshipHistory logs={logs} weights={weights} />;
      case 'guide': return <WorshipGuide />;
      case 'contact': return <ContactUs />;
      case 'notifications': return <Notifications onBack={() => setActiveTab('dashboard')} remindersManager={scheduledReminders} initialTab={notificationsInitialTab} unreadUpdatesCount={unreadUpdatesCount} onMarkUpdatesSeen={() => setUnreadUpdatesCount(0)} sahabaUnreadCount={sahabaUnread} onMarkSahabaSeen={() => setSahabaUnread(0)} onOpenSahaba={() => setActiveTab('sahaba')} />;
      case 'more': return <MorePage onOpen={(tab) => setActiveTab(tab as Tab)} appearance={appearance} onAppearanceChange={setAppearance} />;
      default: return null;
    }
  };

  if (!isAppReady) return (
    <div className="min-h-screen bg-emerald-900 flex flex-col items-center justify-center gap-4">
      <img
        src="/assets/awrad-logo.png"
        alt="شعار تطبيق أوراد"
        className="w-20 h-20 rounded-[1.5rem] shadow-2xl object-cover border border-white/20"
      />
      <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
    </div>
  );
  if (!user) return <Onboarding installPrompt={deferredPrompt} onComplete={(u, restoredLogs, restoredBooks) => { if (!restoredLogs) { markWelcomePending(); markAllChangelogAsSeen(); setUnreadUpdatesCount(0); setNotificationsInitialTab('reminders'); setShowWelcomeTour(true); } setUser(u); localStorage.setItem('worship_user', JSON.stringify(u)); if (restoredLogs) { const parsedLogs = JSON.parse(restoredLogs); setLogs(parsedLogs); localStorage.setItem('worship_logs', JSON.stringify(parsedLogs)); } if (restoredBooks) { const parsedBooks = JSON.parse(restoredBooks); setBooks(parsedBooks); localStorage.setItem('worship_books', JSON.stringify(parsedBooks)); } }} />;

  return (
    <div className="no-print min-h-screen pb-32 bg-slate-50 text-right" dir="rtl">
      <OfflineIndicator />

      {/* التنبيه التفاعلي المباشر للصلوات والأذكار */}
      {!isMushafFullScreen && (
        <InAppReminderBanner
          alert={scheduledReminders.activeAlert}
          onDismiss={scheduledReminders.dismissAlert}
        />
      )}

      {!isMushafFullScreen && (
        <header className="bg-emerald-800 text-white p-4 pb-20 rounded-b-[3rem] shadow-xl relative overflow-hidden z-10">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-700 rounded-full -translate-y-16 translate-x-16 opacity-30 blur-2xl"></div>
          <div className="relative z-10 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 w-full">
              <button onClick={() => setActiveTab('profile')} className="p-2 hover:bg-white/10 rounded-full transition-all active:scale-95 shrink-0"><UserCircle className="w-8 h-8 text-white" /></button>
              <div className="flex-1 flex items-center justify-center gap-2.5 min-w-0">
                <img
                  src="/assets/awrad-logo.png"
                  alt="شعار أوراد"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl shadow-md object-cover border border-white/25 shrink-0"
                />
                <div className="flex flex-col items-start min-w-0">
                  <h1 className="text-sm sm:text-base md:text-xl font-black header-font leading-tight whitespace-normal">إدارة العبادات والأوراد</h1>
                  <span className="text-[10px] sm:text-xs text-emerald-200 header-font font-bold truncate mt-0.5 opacity-80">مرحباً، {user.name}</span>
                  {activeTab === 'dashboard' && (
                    <a href="https://raficquran.vercel.app" target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px] sm:text-xs font-black header-font text-amber-300 bg-white/10 border border-white/15 px-2.5 py-0.5 rounded-full hover:bg-white/20 transition-colors">
                      اطّلع على تطبيق رفيق ↗
                    </a>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0"><PWAInstallButton variant="header" /><button onClick={() => setActiveTab('guide')} className={`p-2.5 rounded-full transition-all border ${activeTab === 'guide' ? 'bg-amber-400 text-emerald-900 border-white' : 'bg-white/10 text-white/70 border-white/20'}`}><Lightbulb className="w-5 h-5" /></button><button onClick={() => { setNotificationsInitialTab(sahabaUnread > 0 ? 'sahaba' : unreadUpdatesCount > 0 ? 'changelog' : 'reminders'); setActiveTab('notifications'); setHasNewNotifications(false); }} className={`p-2.5 rounded-full transition-all border relative ${activeTab === 'notifications' ? 'bg-yellow-400 text-emerald-900 border-white' : 'bg-white/10 text-white/70 border-white/20'}`} title={sahabaUnread > 0 ? `${sahabaUnread} تفاعل جديد في صحبة` : unreadUpdatesCount > 0 ? `${unreadUpdatesCount} تحديثات جديدة` : 'الإشعارات وسجل التحديثات'}><Bell className="w-5 h-5" />{(hasNewNotifications || unreadUpdatesCount > 0 || sahabaUnread > 0) && (<span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-rose-500 rounded-full border border-white animate-pulse"></span>)}</button></div>
            </div>
            <div className="flex flex-col items-center gap-1.5"><div className="flex items-center gap-1.5 text-[11px] font-black text-white bg-white/10 px-4 py-1.5 rounded-full border border-white/10 shadow-sm backdrop-blur-sm"><Calendar className="w-3.5 h-3.5 text-yellow-400" />{hijriDate}</div></div>
            <div className="mt-2 bg-white/10 backdrop-blur-xl rounded-3xl p-4 w-full flex items-center justify-between border border-white/20 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-2xl ${todayScore < 0 ? 'bg-rose-500/20 text-rose-300' : 'bg-yellow-400/20 text-yellow-400'}`}>
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1.5 mb-1">
                    <p className="text-[10px] text-emerald-200 uppercase font-black header-font leading-none">الرصيد الروحي</p>
                    {todayScore < 0 && (
                      <span className="text-[9px] bg-rose-500/30 text-rose-200 border border-rose-400/30 px-1.5 py-0.5 rounded-full font-bold">
                        عجز بالرصيد
                      </span>
                    )}
                  </div>
                  <span className={`text-2xl font-black font-mono tabular-nums leading-none ${todayScore < 0 ? 'text-rose-300' : 'text-white'}`}>
                    {todayScore.toLocaleString()}
                  </span>
                </div>
              </div>
              <button onClick={() => setActiveTab('history')} className="text-right flex flex-col items-end hover:bg-white/20 p-2 px-3 rounded-2xl transition-all" title="سجل الأيام والأوراد">
                <p className="text-[10px] text-emerald-200 font-bold header-font leading-none mb-0.5 flex items-center gap-1">
                  {currentDate === getIslamicDateString() && isCurrentIslamicNight() && (
                    <span className="text-[9px] bg-amber-400 text-emerald-950 px-1.5 py-0.2 rounded-md font-black">ليلة</span>
                  )}
                  <span>{format(new Date(currentDate.replace(/-/g, '/')), 'eeee', { locale: ar })}</span>
                </p>
                <p className="text-sm font-black header-font">{format(new Date(currentDate.replace(/-/g, '/')), 'dd MMMM', { locale: ar })}</p>
              </button>
            </div>

            {/* زر تقييم الأسبوع الحالي أسفل الرصيد الروحي */}
            <button
              onClick={() => {
                setWeekEvalInitialTab('custom_goals');
                setShowWeekEvalModal(true);
              }}
              className="w-full bg-emerald-950/40 hover:bg-emerald-950/60 backdrop-blur-xl rounded-2xl p-3 px-4 border border-white/20 hover:border-amber-400/60 transition-all duration-200 shadow-xl flex items-center justify-between group active:scale-[0.99] text-white"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-500 text-emerald-950 flex items-center justify-center font-black shadow-md shrink-0 group-hover:scale-105 transition-transform">
                  <TrendingUp className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-black header-font text-white">تقييم الأسبوع الحالي</span>
                    <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 border border-emerald-400/30">
                      أسبوع واحد (الأحد - السبت)
                    </span>
                  </div>
                  <p className="text-[10px] sm:text-[11px] text-emerald-200/90 font-bold mt-0.5">
                    يتجدد كل ليلة أحد • الهدف التراكمي: <span className="font-mono font-black text-amber-300">{currentWeekStats.cumulativePercentage}%</span>
                    <span className="text-[9px] opacity-75 mr-1.5 font-mono">({currentWeekStats.cumulativeScore.toLocaleString()} / {currentWeekStats.cumulativeTarget.toLocaleString()} ن)</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex flex-col items-end">
                  <span className={`text-base sm:text-lg font-black font-mono leading-none ${currentWeekStats.cumulativePercentage >= 100 ? 'text-emerald-300' : currentWeekStats.cumulativePercentage >= 75 ? 'text-amber-300' : 'text-yellow-200'}`}>
                    {currentWeekStats.cumulativePercentage}%
                  </span>
                  <div className="w-14 sm:w-16 h-1.5 bg-black/30 rounded-full overflow-hidden mt-1 border border-white/10">
                    <div 
                      className={`h-full rounded-full transition-all duration-500 ${currentWeekStats.cumulativePercentage >= 100 ? 'bg-gradient-to-r from-emerald-400 to-teal-300' : 'bg-gradient-to-r from-amber-400 to-yellow-300'}`}
                      style={{ width: `${Math.max(0, Math.min(100, currentWeekStats.cumulativePercentage))}%` }}
                    ></div>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-emerald-300/70 group-hover:text-amber-300 group-hover:-translate-x-0.5 transition-all" />
              </div>
            </button>
          </div>
        </header>
      )}
      <main className={isMushafFullScreen ? 'p-0 m-0 w-full' : 'px-4 -mt-8 relative z-20 max-w-2xl mx-auto'}>
        {!isMushafFullScreen && !['dashboard', 'entry', 'athkar', 'quran', 'sahaba', 'leaderboard', 'more'].includes(activeTab) && (
          <div className="mb-4 flex items-center gap-2" aria-label="الرجوع">
            <button type="button" onClick={() => setActiveTab('more')} className="min-h-11 px-4 rounded-full bg-white border border-slate-200 shadow-sm text-slate-700 font-black header-font flex items-center gap-1.5 active:scale-95 transition-all">
              <ArrowRight className="w-4 h-4" /> المزيد
            </button>
            <button type="button" onClick={() => setActiveTab('dashboard')} className="min-h-11 px-4 rounded-full bg-white border border-slate-200 shadow-sm text-slate-700 font-black header-font active:scale-95 transition-all">
              الرئيسية
            </button>
          </div>
        )}
        {renderContent()}
      </main>
      
      {!isMushafFullScreen && (
        <div className="fixed bottom-3 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-xl px-2 pointer-events-none flex justify-center app-bottom-nav-container">
          <nav aria-label="التنقل الرئيسي" className="pointer-events-auto w-full bg-white/95 shadow-2xl rounded-[2rem] px-1 py-2 grid grid-cols-7 items-stretch border border-slate-200 backdrop-blur-lg">
            {[
              {id: 'dashboard', icon: LayoutDashboard, label: 'الرئيسية'},
              {id: 'entry', icon: PenLine, label: 'تسجيل'},
              {id: 'athkar', icon: ScrollText, label: 'الأذكار'},
              {id: 'quran', icon: BookOpen, label: 'القرآن'},
              {id: 'sahaba', icon: Users, label: 'صحبة'},
              {id: 'leaderboard', icon: Medal, label: 'المنافسة'},
              {id: 'more', icon: LayoutGrid, label: 'المزيد'},
            ].map((tab) => {
              const isActive = tab.id === 'more'
                ? !['dashboard', 'entry', 'athkar', 'quran', 'sahaba', 'leaderboard'].includes(activeTab)
                : activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveTab(tab.id as Tab)}
                  className={`min-w-0 min-h-[3.75rem] rounded-3xl px-0.5 py-1.5 flex flex-col items-center justify-center gap-1 transition-all duration-200 active:scale-95 ${isActive ? 'bg-emerald-700 text-white shadow-md' : 'text-slate-500 hover:text-emerald-700 hover:bg-emerald-50'}`}
                >
                  <tab.icon className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0" />
                  <span className="text-[10px] sm:text-[11px] leading-tight font-black header-font whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* نافذة تقييم الأسبوع الحالي التراكمي والأهداف المخصصة */}
      <CurrentWeekEvaluationModal
        isOpen={showWeekEvalModal}
        onClose={() => setShowWeekEvalModal(false)}
        logs={logs}
        weights={weights}
        targetScore={targetScore}
        currentDate={currentDate}
        initialTab={weekEvalInitialTab}
        onNavigateTab={(tab) => setActiveTab(tab as any)}
        onOpenShareCard={() => setShowWeeklyShareModal(true)}
        onSelectDate={(dStr) => {
          setCurrentDate(dStr);
          setActiveTab('dashboard');
        }}
      />

      {/* نافذة بطاقة الحصاد الأسبوعي للمشاركة */}
      <WeeklyCardModal
        isOpen={showWeeklyShareModal}
        onClose={() => setShowWeeklyShareModal(false)}
        logs={logs}
        weights={weights}
        user={user}
        targetScore={targetScore}
      />

      {/* نافذة متابعة الحفظ والمراجعة التكرارية */}
      {showHifzTracker && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowHifzTracker(false); }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-hidden animate-in fade-in"
        >
          <div className="max-w-2xl w-full max-h-[90dvh] flex flex-col">
            <QuranHifzRepetitionTracker
              onClose={() => setShowHifzTracker(false)}
              onNavigateMushaf={() => {
                setShowHifzTracker(false);
                setActiveTab('quran');
              }}
            />
          </div>
        </div>
      )}

      {/* نافذة تحليل أثر العبادة على النفس */}
      {showWorshipMindCorrelation && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowWorshipMindCorrelation(false); }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-hidden animate-in fade-in"
        >
          <div className="max-w-xl w-full max-h-[90dvh] flex flex-col">
            <WorshipMindCorrelation
              logs={logs}
              onClose={() => setShowWorshipMindCorrelation(false)}
            />
          </div>
        </div>
      )}

      {/* جولة ترحيبية للمستخدم الجديد تظهر مرة واحدة */}
      {showWelcomeTour && (
        <WelcomeTour
          userName={user.name?.split(' ')[0]}
          onClose={() => { clearWelcomePending(); setShowWelcomeTour(false); }}
          onOpenGuide={() => { clearWelcomePending(); setShowWelcomeTour(false); setActiveTab('guide'); }}
        />
      )}

      {/* احتفال فتح وسام جديد — يظهر فور التسجيل في نفس الصفحة */}
      {badgeCelebration && (
        <BadgeCelebrationModal badge={badgeCelebration} onClose={() => setBadgeCelebration(null)} />
      )}

      {/* احتفال تفعّل وسام من أوسمة الأبرار اليوم */}
      {dailyBadgeCelebration && (
        <BadgeCelebrationModal dailyBadge={dailyBadgeCelebration} onClose={() => setDailyBadgeCelebration(null)} />
      )}

      {/* احتفال بلوغ الهدف اليومي — يظهر فور الوصول للهدف */}
      {targetCelebration && (
        <BadgeCelebrationModal isTarget targetScore={targetScore} onClose={() => setTargetCelebration(false)} />
      )}

      {/* نافذة كفارات تأديب النفس بالطاعات البديلة */}
      {showKaffarahModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowKaffarahModal(false); }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-hidden animate-in fade-in"
        >
          <div className="max-w-xl w-full max-h-[90dvh] flex flex-col">
            <KaffarahSystem
              onClose={() => setShowKaffarahModal(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
