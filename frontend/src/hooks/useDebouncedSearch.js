import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../lib/apiClient';

export default function useDebouncedSearch(term, type, genre, router) {
  const query = term.trim();
  const key = JSON.stringify([query, type, genre]);
  const [cache, setCache] = useState({});
  const result = cache[key];
  const cached = !!result && !result.error && type !== 'playlist';

  useEffect(() => {
    if (!query || cached) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        if (/^https?:\/\//i.test(query)) {
          const conversion = await fetch('/api/convert', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: query }), signal,
          });
          const data = await conversion.json();
          if (data.success && data.redirectUrl && !signal.aborted) {
            router.push(data.redirectUrl);
            return;
          }
        }
        let items;
        if (type === 'playlist') {
          items = ['customPlaylists', 'savedPlaylists'].flatMap(name => JSON.parse(localStorage.getItem(name) || '[]'))
            .filter(item => (item.title || item.name || '').toLowerCase().includes(query.toLowerCase()))
            .map(item => ({ ...item, type, title: item.title || item.name, url: item.image || item.url }));
        } else {
          const params = new URLSearchParams({ q: genre ? 'tag:"' + query + '"' : query, type, limit: '20' });
          const res = await fetch(API_BASE_URL + '/search?' + params, { signal });
          if (!res.ok) throw new Error('Catalog unavailable');
          items = (await res.json()).results || [];
        }
        if (!signal.aborted) setCache(previous => ({
          ...Object.fromEntries(Object.entries(previous).slice(-11)), [key]: { items },
        }));
      } catch {
        if (!signal.aborted) setCache(previous => ({ ...previous, [key]: { items: [], error: true } }));
      }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, type, genre, key, router, cached]);

  return {
    searchResults: result?.items || [],
    loading: !!query && !result,
    failed: result?.error,
  };
}
