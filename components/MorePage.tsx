import React from 'react';
import {
  BarChart3,
  Bell,
  BookMarked,
  CheckSquare,
  ChevronLeft,
  Heart,
  History,
  Library,
  Lightbulb,
  Medal,
  Moon,
  NotebookPen,
  Orbit,
  Send,
  Shield,
  Sun,
  Target,
  Timer,
  Type,
  UserCircle,
} from 'lucide-react';
import type { AppearanceSettings } from '../utils/appearance';

interface MorePageProps {
  onOpen: (tab: string) => void;
  appearance: AppearanceSettings;
  onAppearanceChange: (settings: AppearanceSettings) => void;
}

const GROUPS = [
  {
    title: 'عبادة وتخطيط',
    items: [
      { id: 'tasks', label: 'المهام', description: 'مهامك وخطتك اليومية', icon: CheckSquare },
      { id: 'fortress', label: 'قلعة الإيمان', description: 'أقسام القلعة ومتابعتها', icon: Shield },
      { id: 'forty', label: 'تحدي الأربعين', description: 'متابعة تحدي الأربعين يومًا', icon: Target },
      { id: 'heart', label: 'التزكية', description: 'متابعة أعمال القلب وتزكيته', icon: Heart },
      { id: 'subha', label: 'السبحة', description: 'عداد التسبيح والأذكار', icon: Orbit },
      { id: 'timer', label: 'المؤقت', description: 'مؤقت العبادة والتركيز', icon: Timer },
    ],
  },
  {
    title: 'متابعة وتقدم',
    items: [
      { id: 'stats', label: 'إحصائيات', description: 'تقارير تقدمك ومؤشراتك', icon: BarChart3 },
      { id: 'history', label: 'سجل الأيام', description: 'سجل أيامك وأورادك السابقة', icon: History },
      { id: 'leaderboard', label: 'المنافسة', description: 'ترتيب المنافسة والمشاركين', icon: Medal },
    ],
  },
  {
    title: 'معرفة وتدوين',
    items: [
      { id: 'library', label: 'المكتبة', description: 'كتبك وتقدم قراءتك', icon: Library },
      { id: 'notes', label: 'اليوميات', description: 'خواطرك وتدويناتك', icon: NotebookPen },
      { id: 'guide', label: 'الدليل', description: 'شرح أقسام التطبيق واستخدامه', icon: Lightbulb },
    ],
  },
  {
    title: 'حساب وتواصل',
    items: [
      { id: 'profile', label: 'الملف والإعدادات', description: 'بياناتك وإعدادات التطبيق والمزامنة', icon: UserCircle },
      { id: 'notifications', label: 'الإشعارات والتذكيرات', description: 'التذكيرات والتحديثات وتفاعلات صحبة', icon: Bell },
      { id: 'contact', label: 'تواصل', description: 'مراسلة فريق التطبيق', icon: Send },
    ],
  },
] as const;

const MorePage: React.FC<MorePageProps> = ({ onOpen, appearance, onAppearanceChange }) => (
  <div className="space-y-5 animate-in fade-in duration-300 pb-8 text-right" dir="rtl">
    <div className="bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100">
      <h2 className="text-xl font-black text-slate-800 header-font">المزيد</h2>
      <p className="text-sm text-slate-500 font-bold mt-1">
        كل أقسام أوراد الأخرى هنا؛ اضغط أي قسم لفتح صفحته كاملة.
      </p>
    </div>

    <section className="bg-white rounded-[2rem] p-6 shadow-sm border border-slate-100" aria-labelledby="eye-comfort-title">
      <div className="flex items-center gap-3 mb-5">
        <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700">
          <Moon className="w-5 h-5" />
        </div>
        <div>
          <h3 id="eye-comfort-title" className="font-black text-slate-800 header-font">راحة العين</h3>
          <p className="text-xs text-slate-500 font-bold">تُحفظ اختياراتك على هذا الجهاز.</p>
        </div>
      </div>

      <p className="text-sm font-black text-slate-700 mb-2">المظهر</p>
      <div className="grid grid-cols-3 gap-2 mb-5" role="group" aria-label="اختيار المظهر">
        {([
          { value: 'light', label: 'نهاري', icon: Sun },
          { value: 'dark', label: 'ليلي', icon: Moon },
          { value: 'auto', label: 'تلقائي', icon: BookMarked },
        ] as const).map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={appearance.theme === option.value}
            onClick={() => onAppearanceChange({ ...appearance, theme: option.value })}
            className={`min-h-12 rounded-2xl border px-2 py-2 font-black header-font flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
              appearance.theme === option.value
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-300'
            }`}
          >
            <option.icon className="w-4 h-4" />
            {option.label}
          </button>
        ))}
      </div>

      <p className="text-sm font-black text-slate-700 mb-2 flex items-center gap-1.5">
        <Type className="w-4 h-4 text-emerald-700" /> حجم الخط
      </p>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="اختيار حجم الخط">
        {([
          { value: 'small', label: 'صغير' },
          { value: 'medium', label: 'متوسط' },
          { value: 'large', label: 'كبير' },
        ] as const).map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={appearance.fontSize === option.value}
            onClick={() => onAppearanceChange({ ...appearance, fontSize: option.value })}
            className={`min-h-12 rounded-2xl border px-2 py-2 font-black header-font transition-all active:scale-95 ${
              appearance.fontSize === option.value
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-300'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500 font-bold mt-3">
        يمكنك أيضًا تكبير أي صفحة بإصبعيك أو من إعدادات المتصفح.
      </p>
    </section>

    {GROUPS.map((group) => (
      <section key={group.title} className="bg-white rounded-[2rem] p-5 sm:p-6 shadow-sm border border-slate-100">
        <h3 className="font-black text-slate-800 header-font mb-3">{group.title}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {group.items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className="w-full min-h-[4.5rem] rounded-2xl border border-slate-100 bg-slate-50/70 hover:bg-emerald-50 hover:border-emerald-200 px-4 py-3 flex items-center gap-3 text-right transition-all active:scale-[0.99]"
            >
              <span className="w-11 h-11 shrink-0 rounded-2xl bg-white text-emerald-700 border border-slate-100 flex items-center justify-center shadow-sm">
                <item.icon className="w-5 h-5" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-black text-slate-800 header-font">{item.label}</span>
                <span className="block text-xs text-slate-500 font-bold mt-0.5">{item.description}</span>
              </span>
              <ChevronLeft className="w-5 h-5 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    ))}
  </div>
);

export default MorePage;
