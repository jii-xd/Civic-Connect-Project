import { useState, useCallback } from 'react';

export function usePagePagination(initialLimit = 20) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(initialLimit);
  const [total, setTotal] = useState(0);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasMore = page < totalPages;

  const prev = useCallback(() => setPage((p) => Math.max(1, p - 1)), []);
  const next = useCallback(() => setPage((p) => (p < totalPages ? p + 1 : p)), [totalPages]);
  const reset = useCallback(() => setPage(1), []);

  return {
    page,
    limit,
    total,
    totalPages,
    hasMore,
    setTotal,
    setLimit,
    prev,
    next,
    reset,
  };
}
