import {useCallback, useEffect, useState} from 'react';
import {AppState} from 'react-native';

/**
 * Lightweight connectivity check without requiring native NetInfo packages.
 * Probes a zero-byte endpoint on mount and whenever app returns to foreground.
 */
export function useIsOffline(pollMs = 25_000): {
  isOffline: boolean;
  recheck: () => void;
} {
  const [isOffline, setIsOffline] = useState(false);

  const check = useCallback(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch('https://clients3.google.com/generate_204', {
        method: 'HEAD',
        signal: controller.signal,
      });
      setIsOffline(!res || (!res.ok && res.status >= 500));
    } catch {
      setIsOffline(true);
    } finally {
      clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    void check();
    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void check();
      }
    });
    const interval = setInterval(() => {
      void check();
    }, pollMs);
    return () => {
      appSub.remove();
      clearInterval(interval);
    };
  }, [check, pollMs]);

  return {isOffline, recheck: check};
}
