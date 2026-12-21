import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { Landing } from './Landing.tsx';

const App = lazy(async () => ({ default: (await import('./App.tsx')).App }));

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function getProductRoute() {
  return window.location.hash !== '' && window.location.hash !== '#workflow';
}

export function DemoRoot() {
  const product = useSyncExternalStore(subscribe, getProductRoute);

  useEffect(() => {
    if (product) window.scrollTo(0, 0);
  }, [product]);

  return product
    ? <Suspense fallback={<main className="demo-loading" role="status">Opening release board…</main>}><App /></Suspense>
    : <Landing />;
}
