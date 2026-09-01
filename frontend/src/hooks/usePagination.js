import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Page state for the contract's paginated envelope
 * `{ items, page, limit, total, hasMore }`.
 *
 * @param {(args: { page: number, limit: number, signal: AbortSignal }) => Promise<object>} fetchPage
 * @param {object} [options]
 * @param {number} [options.limit=12]
 * @param {Array}  [options.deps=[]]     values that reset back to page 1
 * @param {boolean}[options.enabled=true]
 */
export default function usePagination(fetchPage, { limit = 12, deps = [], enabled = true } = {}) {
  const depsKey = JSON.stringify(deps ?? []);

  const fetchRef = useRef(fetchPage);
  useEffect(() => {
    fetchRef.current = fetchPage;
  }, [fetchPage]);

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  /** The whole payload of the most recent page — carries extras like unreadCount. */
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const requestId = useRef(0);
  const controllers = useRef(new Set());

  useEffect(
    () => () => {
      for (const controller of controllers.current) controller.abort();
      controllers.current.clear();
    },
    [],
  );

  const run = useCallback(
    async (targetPage, mode) => {
      requestId.current += 1;
      const id = requestId.current;
      const controller = new AbortController();
      controllers.current.add(controller);

      if (mode === 'append') setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const payload = await fetchRef.current({ page: targetPage, limit, signal: controller.signal });
        if (id !== requestId.current) return;

        const pageItems = Array.isArray(payload?.items)
          ? payload.items
          : Array.isArray(payload)
            ? payload
            : [];

        setItems((current) => (mode === 'append' ? [...current, ...pageItems] : pageItems));
        setPage(Number(payload?.page ?? targetPage));
        setTotal(Number(payload?.total ?? pageItems.length));
        setHasMore(
          typeof payload?.hasMore === 'boolean' ? payload.hasMore : pageItems.length >= limit,
        );
        setMeta(payload ?? null);
      } catch (caught) {
        if (id !== requestId.current || caught?.code === 'CANCELLED') return;
        setError(caught);
        if (mode !== 'append') {
          setItems([]);
          setHasMore(false);
        }
      } finally {
        controllers.current.delete(controller);
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [limit],
  );

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    run(1, 'reset');
    // depsKey is the serialised form of `deps`, which is the intended trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depsKey, enabled, run]);

  const loadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    run(page + 1, 'append');
  }, [loading, loadingMore, hasMore, page, run]);

  const reload = useCallback(() => run(1, 'reset'), [run]);

  return {
    items,
    setItems,
    page,
    limit,
    total,
    hasMore,
    meta,
    loading,
    loadingMore,
    /** True only for the very first paint, so skeletons show once. */
    isInitialLoading: loading && items.length === 0,
    error,
    loadMore,
    reload,
  };
}

export { usePagination };
