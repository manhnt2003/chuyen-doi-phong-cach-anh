import { useState, useEffect, useRef, useCallback } from 'react';

type Updater<T> = T | ((prev: T) => T);

/**
 * Drop-in localStorage replacement for the original Google Flow useFlowState hook.
 * Synchronously hydrates from localStorage without cascading effect renders.
 */
export function useFlowState<T>(
  key: string,
  defaultValue: T,
  isValid: (raw: unknown) => raw is T,
): [T, (value: Updater<T>) => void, boolean] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw);
        if (isValid(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Corrupted or unavailable storage: keep default state.
    }
    return defaultValue;
  });

  const keyRef = useRef(key);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    keyRef.current = key;
  }, [key]);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    if (!next) return;
    try {
      localStorage.setItem(keyRef.current, JSON.stringify(next.value));
    } catch {
      // Storage unavailable: continue with in-memory state.
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [flush]);

  const setValue = useCallback(
    (value: Updater<T>) => {
      setState((prev) => {
        const next =
          typeof value === 'function' ? (value as (p: T) => T)(prev) : value;
        pending.current = { value: next };
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, 300);
        return next;
      });
    },
    [flush],
  );

  return [state, setValue, true];
}
