import React, { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { BilingualText, MockBadge, ScoreBadge } from '../components/Badges';
import { FilterBar } from '../components/FilterBar';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function OpportunityViewPage({ realOnly }) {
  const [filters, setFilters] = useState({
    search: '',
    dateFrom: '',
    dateTo: '',
    isMock: '',
    sort: 'score_desc',
    includeInsufficient: 'false',
  });

  const effectiveFilters = realOnly ? { ...filters, isMock: 'false' } : filters;
  const { data, loading, error, reload } = useAsync(
    () => api.getOpportunities(effectiveFilters),
    [JSON.stringify(effectiveFilters)]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <Lightbulb className="h-5 w-5 text-amber-500" />
            Opportunity View (High Demand + Low Competition)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sub-niches ranked by estimated demand index minus competition index (few entrenched high-review listings).
          </p>
        </div>
        {data && <MockBadge isMock={data.hasMockData} />}
      </div>

      <FilterBar filters={filters} onChange={setFilters} exportType="opportunities" />

      {loading && <LoadingState message="Scoring market opportunities..." />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {!loading && !error && data?.items?.length === 0 && (
        <EmptyState title="No opportunities available" description="Run a scan or upload multi-day CSVs to compute opportunities." />
      )}

      {!loading && !error && data?.items?.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.items.map((item, idx) => (
            <div
              key={item.refId}
              className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ozon-500/10 text-xs font-bold text-ozon-600 dark:text-blue-400">
                    #{idx + 1}
                  </span>
                  <BilingualText ru={item.labelRu} en={item.labelEn} />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <ScoreBadge item={item} />
                  <MockBadge isMock={item.isMock} />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center text-xs dark:bg-slate-950/60">
                <div>
                  <div className="text-slate-500">Demand (EST)</div>
                  <div className="font-bold text-emerald-600 dark:text-emerald-400">
                    {item.details?.demandIndex ?? '—'}/100
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Competition (EST)</div>
                  <div className="font-bold text-rose-600 dark:text-rose-400">
                    {item.details?.competitionIndex ?? '—'}/100
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Avg Reviews</div>
                  <div className="font-bold">{item.details?.avgReviews ?? '—'}</div>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">
                <strong>Why:</strong> {item.details?.explanation || 'Insufficient data'}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
