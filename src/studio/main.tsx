import '@fontsource-variable/jetbrains-mono';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { store } from './state/store';
import './styles.css';

// Development-only handle for poking at the running editor from the browser console and automated checks.
if (import.meta.env.DEV) (window as unknown as { __studio: unknown }).__studio = { store };

// No <StrictMode>: the engine owns WebGL contexts and a render loop; mounting it twice in development would create
// (and immediately destroy) a second renderer on the same canvas.
createRoot(document.getElementById('root')!).render(<App />);
