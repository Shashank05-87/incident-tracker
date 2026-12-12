import { useCallback, useEffect, useRef } from 'react';

/**
 * Returns a stable `isMounted()` for async handlers: after an `await`, check it before setting state,
 * so a response that lands after the component is gone (e.g. once the page navigated away) is ignored.
 */
export function useIsMounted() {
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => mounted.current, []);
}
