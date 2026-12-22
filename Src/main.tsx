import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (import.meta.env.DEV) {
  // Unregister any stale dev service worker so preview always loads latest changes
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      for (const reg of regs) {
        void reg.unregister();
      }
    });
  }
} else {
  registerSW({
    immediate: true,
    onNeedRefresh() {
      // Silent update without disrupting user session or forcing abrupt page reload
    },
    onOfflineReady() {
      // Offline ready
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
