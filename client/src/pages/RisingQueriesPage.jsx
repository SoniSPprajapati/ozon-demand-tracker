import React, { useState } from 'react';
import { ExternalLink, Globe, TrendingUp } from 'lucide-react';
import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { BilingualText, DeltaBadge, MockBadge, ScoreBadge } from '../components/Badges';
import { FilterBar } from '../components/FilterBar';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function RisingQueriesPage({ realOnly }) {
  const [filters, setFilters] = useState({
    search: '',
    dateFrom: '',
    dateTo: '',
    isMock: '',
    source: '',
    categoryId: '',
    includeInsufficient: 'true',
    sort: 'score_desc',
  });

  const effectiveFilters = realOnly ? { ...filters, isMock: 'false' } : filters;

  const { data: catData } = useAsync(() => api.getCategories({ includeExcluded: 'false' }), []);
  const { data, loading, error, reload } = useAsync(
    () => api.getRisingQueries(effectiveFilters),
    [JSON.stringify(effectiveFilters)]
  );
  const { data: gtDaily } = useAsync(() => api.getGoogleTrendsDaily({ limit: 12 }), []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <TrendingUp className="h-5 w-5 text-emerald-500" />
            Rising Search Queries
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Russian + English queries ranked by estimated relative climb or Google Trends RU index (no exact search volume).
          </p>
        </div>
        {data && <MockBadge isMock={data.hasMockData} />}
      </div>

      <FilterBar
        filters={effectiveFilters}
        onChange={setFilters}
        exportType="queries"
        showSourceFilter={!realOnly}
        extraControls={
          <>
            <select
              value={filters.source}
              onChange={(e) => setFilters({ ...filters, source: e.target.value })}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">All Signal Types</option>
              <option value="google_trends">Google Trends (geo=RU)</option>
              <option value="csv_wordstat">Wordstat CSV</option>
              <option value="csv_ozon_seller">Ozon Seller CSV</option>
              {!realOnly && <option value="mock">Mock Ozon</option>}
            </select>
            <select
              value={filters.categoryId}
              onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">All Included Categories</option>
              {(catData?.categories || []).map((c) => (
                <option key={c.ozonId} value={c.ozonId}>
                  {c.nameEn || c.nameRu} ({c.nameRu})
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={filters.includeInsufficient === 'true'}
                onChange={(e) =>
                  setFilters({ ...filters, includeInsufficient: e.target.checked ? 'true' : 'false' })
                }
              />
              Show insufficient/low-confidence
            </label>
          </>
        }
      />

      {loading && <LoadingState message="Calculating rising queries..." />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {!loading && !error && data?.items?.length === 0 && (
        <EmptyState title="No queries match your filters" description="Try clearing filters, syncing Google Trends, or uploading a CSV." />
      )}

      {!loading && !error && data?.items?.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-950/70">
              <tr>
                <th className="px-4 py-3">Query (RU / EN)</th>
                <th className="px-4 py-3">Category / Signal</th>
                <th className="px-4 py-3">Change</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">First Seen</th>
                <th className="px-4 py-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.items.map((q) => (
                <tr key={`${q.date}-${q.refId}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <BilingualText ru={q.labelRu} en={q.labelEn} />
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {q.source === 'google_trends' ? (
                      <span className="text-sky-700 dark:text-sky-300">
                        Google Trends (RU) · {q.details?.signalType || 'trend'}
                        {q.details?.approxTraffic ? ` · ${q.details.approxTraffic}` : ''}
                      </span>
                    ) : (
                      <BilingualText
                        ru={q.categoryNameRu || q.categoryId || '—'}
                        en={q.categoryNameEn || ''}
                        compact
                      />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <DeltaBadge delta={q.delta} unit={q.source === 'google_trends' ? ' idx' : ' pos'} />
                    {q.details?.earliestPosition && q.details?.latestPosition && (
                      <div className="text-[11px] text-slate-400">
                        #{q.details.earliestPosition} → #{q.details.latestPosition}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <ScoreBadge item={q} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {q.details?.firstSeenAt || q.date}
                  </td>
                  <td className="px-4 py-3">
                    <MockBadge isMock={q.isMock} source={q.source} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Daily Google Trends RU RSS Panel */}
      {gtDaily?.items?.length > 0 && (
        <div className="rounded-xl border border-sky-200 bg-white p-4 shadow-sm dark:border-sky-900/60 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Globe className="h-4 w-4 text-sky-600" />
                Daily Trending Searches in Russia ({gtDaily.date})
              </h2>
              <p className="text-xs text-sky-700 dark:text-sky-300">{gtDaily.label}</p>
            </div>
            <MockBadge isMock={false} source="google_trends" />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {gtDaily.items.map((item) => (
              <div
                key={`${item.date}-${item.titleRu}`}
                className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-2">
                  <BilingualText ru={item.titleRu} en={item.titleEn} compact />
                  {item.approxTraffic && (
                    <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                      {item.approxTraffic}
                    </span>
                  )}
                </div>
                {item.relatedNewsLinks?.length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                    {item.relatedNewsLinks.slice(0, 2).map((nl, i) => (
                      <a
                        key={i}
                        href={nl.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[11px] text-ozon-600 hover:underline dark:text-blue-400 truncate"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{nl.title || nl.source || nl.url}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
