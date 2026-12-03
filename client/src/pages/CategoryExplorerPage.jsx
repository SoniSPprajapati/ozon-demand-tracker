import React, { useMemo, useState } from 'react';
import { CheckCircle2, FolderTree, Search, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { BilingualText, MockBadge, ScoreBadge } from '../components/Badges';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function CategoryExplorerPage({ realOnly }) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  const mockParam = realOnly ? { isMock: 'false' } : {};
  const { data: catData, loading, error, reload } = useAsync(
    () => api.getCategories(mockParam),
    [realOnly]
  );
  const { data: heatData, reload: reloadHeat } = useAsync(
    () => api.getCategoryHeat({ includeInsufficient: 'true', limit: 200, ...mockParam }),
    [realOnly]
  );
  const { data: detailQueries } = useAsync(
    () =>
      selectedId
        ? api.getRisingQueries({ categoryId: selectedId, limit: 20, ...mockParam })
        : Promise.resolve(null),
    [selectedId, realOnly]
  );
  const { data: detailProducts } = useAsync(
    () =>
      selectedId
        ? api.getRisingProducts({ categoryId: selectedId, limit: 20, ...mockParam })
        : Promise.resolve(null),
    [selectedId, realOnly]
  );

  const heatByCat = useMemo(() => {
    const map = new Map();
    for (const item of heatData?.items || []) {
      map.set(item.refId, item);
    }
    return map;
  }, [heatData]);

  const categories = useMemo(() => {
    const list = catData?.categories || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.nameRu?.toLowerCase().includes(q) ||
        c.nameEn?.toLowerCase().includes(q)
    );
  }, [catData, search]);

  const selectedCat = categories.find((c) => c.ozonId === selectedId) || null;

  async function handleToggleExclude(cat, e) {
    e.stopPropagation();
    setTogglingId(cat.ozonId);
    try {
      await api.updateCategory(cat.ozonId, { isExcluded: !cat.isExcluded });
      await api.recomputeTrends();
      reload();
      reloadHeat();
    } finally {
      setTogglingId(null);
    }
  }

  if (loading) return <LoadingState message="Loading category tree..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <FolderTree className="h-5 w-5 text-ozon-500" />
            Category Explorer
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any category to inspect queries &amp; products, or toggle Include/Exclude status.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter categories (RU / EN)..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
      </div>

      {categories.length === 0 ? (
        <EmptyState title="No categories found" description="Run a mock scan or upload a CSV to populate categories." />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Category Tree List */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
            {categories.map((cat) => {
              const heat = heatByCat.get(cat.ozonId);
              const isSelected = cat.ozonId === selectedId;
              return (
                <div
                  key={cat.ozonId}
                  onClick={() => setSelectedId(cat.ozonId)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    isSelected ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                  }`}
                >
                  <div className={`min-w-0 flex-1 ${cat.level > 0 ? 'pl-5 border-l-2 border-slate-200 dark:border-slate-700' : ''}`}>
                    <div className="flex items-center gap-2">
                      <BilingualText ru={cat.nameRu} en={cat.nameEn} compact />
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <span>Priority: {cat.priority}</span>
                      <span>·</span>
                      <MockBadge isMock={cat.isMock} />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!cat.isExcluded && heat && <ScoreBadge item={heat} />}
                    <button
                      onClick={(e) => handleToggleExclude(cat, e)}
                      disabled={togglingId === cat.ozonId}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        cat.isExcluded
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      {cat.isExcluded ? (
                        <>
                          <XCircle className="h-3.5 w-3.5" /> Excluded
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Included
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Category Detail Panel */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {!selectedCat ? (
              <EmptyState
                title="Select a category"
                description="Choose any category on the left to inspect its heat score, rising queries, and top products."
              />
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div>
                    <BilingualText ru={selectedCat.nameRu} en={selectedCat.nameEn} />
                    <div className="mt-1 text-xs text-slate-500">
                      Path: {(selectedCat.path || []).join(' → ')} · ID: <code>{selectedCat.ozonId}</code>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ScoreBadge item={heatByCat.get(selectedCat.ozonId)} />
                    <MockBadge isMock={selectedCat.isMock} />
                  </div>
                </div>

                {selectedCat.isExcluded ? (
                  <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                    This category is currently <strong>EXCLUDED</strong>. Its queries and products are filtered out of scans and trend calculations.
                  </div>
                ) : (
                  <>
                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Queries in Category ({detailQueries?.items?.length || 0})
                      </h3>
                      {detailQueries?.items?.length ? (
                        <div className="space-y-2">
                          {detailQueries.items.map((q) => (
                            <div
                              key={q.refId}
                              className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-950/60"
                            >
                              <BilingualText ru={q.labelRu} en={q.labelEn} compact />
                              <div className="flex items-center gap-1.5">
                                <ScoreBadge item={q} />
                                <MockBadge isMock={q.isMock} />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No direct queries in this category node (check subcategories if parent).</p>
                      )}
                    </div>

                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Products in Category ({detailProducts?.items?.length || 0})
                      </h3>
                      {detailProducts?.items?.length ? (
                        <div className="space-y-2">
                          {detailProducts.items.map((p) => (
                            <div
                              key={p.refId}
                              className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-950/60"
                            >
                              <BilingualText ru={p.labelRu} en={p.labelEn} compact />
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span>{p.details?.latestPrice ?? 0} ₽</span>
                                <ScoreBadge item={p} />
                                <MockBadge isMock={p.isMock} />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No direct products in this category node.</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
