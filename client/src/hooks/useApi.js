import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs `fn({ signal })` on mount, whenever `deps` change, and on `reload()`.
 * Returns { data, error, loading, reload }.
 *
 * - Every run gets its own AbortController; the previous run is aborted when a new one starts or the
 *   component unmounts, and results from an aborted run are ignored, so a slow stale response can never
 *   overwrite a newer one.
 * - `data` from the last successful run is kept while a new run is in flight (Refresh doesn't blank
 *   the screen); `error` is cleared when a new run starts.
 * - The latest `fn` is always used, so callers may pass an inline arrow; `deps` decides *when* to run.
 */
export function useApi(fn, deps = []) {
  const fnRef = useRef(fn);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ data: null, error: null, loading: true });

  // Declared before the fetching effect, so it runs first and the fetch sees the current fn.
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    const controller = new AbortController();

    // Flagging `loading` in a microtask rather than synchronously keeps it out of the effect body
    // (no cascading render); it still lands before the browser paints.
    Promise.resolve()
      .then(() => {
        if (controller.signal.aborted) return undefined;
        setState((prev) =>
          prev.loading && !prev.error ? prev : { data: prev.data, error: null, loading: true },
        );
        return fnRef.current({ signal: controller.signal });
      })
      .then(
        (data) => {
          if (!controller.signal.aborted) setState({ data, error: null, loading: false });
        },
        (error) => {
          if (!controller.signal.aborted) setState((prev) => ({ data: prev.data, error, loading: false }));
        },
      );

    return () => controller.abort();
    // `deps` is the caller's dependency list; spreading it is the point of this hook.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  return { ...state, reload };
}
