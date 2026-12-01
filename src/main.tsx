import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import '@/styles/index.css';
import App from './App';
import { useApp } from '@/store/app';

// Apply theme before first paint and keep it in sync (login screen included).
const applyTheme = (t: string) => (document.documentElement.dataset.theme = t);
applyTheme(useApp.getState().theme);
useApp.subscribe((s) => applyTheme(s.theme));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
