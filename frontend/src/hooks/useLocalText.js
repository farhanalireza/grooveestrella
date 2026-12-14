import { useSyncExternalStore } from 'react';

function subscribe(refresh) {
  window.addEventListener('storage', refresh);
  window.addEventListener('groove-rating-changed', refresh);
  window.addEventListener('groove-journal-updated', refresh);
  window.addEventListener('groove-storage-change', refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener('groove-rating-changed', refresh);
    window.removeEventListener('groove-journal-updated', refresh);
    window.removeEventListener('groove-storage-change', refresh);
  };
}

export default function useLocalText(key) {
  const value = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) || ''; } catch { return ''; }
  }, () => '');
  function write(next) {
    if (next) localStorage.setItem(key, next);
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event('groove-storage-change'));
  }
  return [value, write];
}
