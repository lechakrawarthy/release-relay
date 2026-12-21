import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './styles.css';

const Root = import.meta.env.MODE === 'demo'
  ? (await import('./DemoRoot.tsx')).DemoRoot
  : (await import('./App.tsx')).App;

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
