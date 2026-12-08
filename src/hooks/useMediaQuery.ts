import { useEffect, useState } from 'react';

/** Reactive wrapper around window.matchMedia (SSR-safe). */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** True on touch-first devices (phones, tablets) where the primary pointer is a finger. */
export const useCoarsePointer = () => useMediaQuery('(pointer: coarse)');

/** Phone-sized layout breakpoint shared with global.css (max-width: 720px). */
export const PHONE_QUERY = '(max-width: 720px)';
