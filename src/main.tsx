import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { isNativeApp } from './native/adhanNative';
import './index.css';

// Register Service Worker for offline caching and PWA installability
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !isNativeApp()) {
  registerSW({
    immediate: true,
  });
}

createRoot(document.getElementById('root')!).render(<App />);
