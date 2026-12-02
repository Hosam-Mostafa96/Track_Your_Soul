
import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { applyAccentColor, getStoredAccentColor } from './utils/accentTheme';
import { startPushActivitySync } from './utils/pushActivity';
import PushPrompt from './components/PushPrompt';

applyAccentColor(getStoredAccentColor(), false);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("خطأ: لم يتم العثور على عنصر root في ملف index.html");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// تسجيل Service Worker التلقائي عبر VitePWA للعمل الكامل بدون إنترنت
if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      console.log('تطبيق أوراد جاهز الآن للعمل بدون اتصال بالإنترنت!');
    }
  });
}

// مزامنة آخر يوم تسجيل مع خادم الإشعارات (لتنبيه عدم التسجيل)
startPushActivitySync();

// دعوة تفعيل الإشعارات (مرة واحدة لكل جهاز) في جذر مستقل دون لمس App
const promptHost = document.createElement('div');
document.body.appendChild(promptHost);
ReactDOM.createRoot(promptHost).render(<PushPrompt />);
