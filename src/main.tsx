import { createRoot } from 'react-dom/client';
import { initAppCheckOnStartup } from './firebaseLite';
import { maybePreloadBettaHeroOnBoot } from './utils/bettaPreload';
import App from './App.tsx';
import './index.css';

// Initialize App Check once at startup (no-op when VITE_RECAPTCHA_SITE_KEY is empty)
initAppCheckOnStartup();

// Start loading the live WebGL BettaHero chunk in parallel before React renders
maybePreloadBettaHeroOnBoot();

createRoot(document.getElementById('root')!).render(<App />);
