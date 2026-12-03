import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { Flame, Lightbulb, ShoppingBag, TrendingUp } from 'lucide-react';
import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { BilingualText, DeltaBadge, MockBadge, ScoreBadge } from '../components/Badges';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { StatusPanels } from '../components/StatusPanels';

export function OverviewPage({ status, onRefreshStatus, onNavigate, realOnly }) {
  const { data, loading, error, reload } = useAsync(
    () => api.getTrendsOverview(realOnly ? { isMock: 'false' } : {}),
    [realOnly]
  );

  const refreshAll = () => {
    reload();
    onRefreshStatus?.();
  };

  return (
    <div className="space-y-6">
      <StatusPanels status={status} onRefresh={refreshAll} />

      {loading && <LoadingState message="Loading today's demand & trend overview..." />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {!loading && !error && data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
            <span>
              Snapshot Date: <strong>{data.date}</strong> · {data.estimateNotice}
            </span>
            <MockBadge isMock={data.hasMockData} />
          </div>

          {data.hottestCategories.length === 0 &&
          data.topRisingQueries.length === 0 &&
          data.topDemandingProducts.length === 0 ? (
            <EmptyState
              title="No computed trends yet"
              description="Click 'Run Mock Scan' above to test with simulated data, or upload a Yandex Wordstat / Ozon Seller CSV."
              action={
                <button
                  onClick={() => onNavigate('csv')}
                  className="rounded-lg bg-ozon-500 px-4 py-2 text-sm font-medium text-white hover:bg-ozon-600"
                >
                  Go to CSV Upload
                </button>
              }
            />
          ) : (
            <>
              {/* Hottest Categories Chart */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-semibold">
                    <Flame className="h-4 w-4 text-orange-500" />
                    Hottest Categories (0–100 ESTIMATE)
                  </h2>
                  <button
                    onClick={() => onNavigate('categories')}
                    className="text-xs font-medium text-ozon-600 hover:underline dark:text-blue-400"
                  >
                    Explore all categories →
                  </button>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.hottestCategories.map((c) => ({
                        name: c.labelEn || c.labelRu,
                        score: c.score ?? 0,
                        ru: c.labelRu,
                      }))}
                      margin={{ top: 10, right: 16, left: 0, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val) => [`${val}/100 (ESTIMATE)`, 'Heat Score']}
                        labelFormatter={(label, payload) =>
                          payload?.[0]?.payload?.ru ? `${payload[0].payload.ru} — ${label}` : label
                        }
                      />
                      <Bar dataKey="score" fill="#005bff" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Top Rising Queries */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-base font-semibold">
                      <TrendingUp className="h-4 w-4 text-emerald-500" />
                      Top Rising Queries
                    </h2>
                    <button
                      onClick={() => onNavigate('queries')}
                      className="text-xs font-medium text-ozon-600 hover:underline dark:text-blue-400"
                    >
                      View all →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.topRisingQueries.slice(0, 6).map((q) => (
                      <div key={q.refId} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <BilingualText ru={q.labelRu} en={q.labelEn} compact />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <DeltaBadge delta={q.delta} unit=" pos" />
                          <ScoreBadge item={q} />
                          <MockBadge isMock={q.isMock} source={q.source} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Opportunities */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-base font-semibold">
                      <Lightbulb className="h-4 w-4 text-amber-500" />
                      Top Low-Competition Opportunities
                    </h2>
                    <button
                      onClick={() => onNavigate('opportunities')}
                      className="text-xs font-medium text-ozon-600 hover:underline dark:text-blue-400"
                    >
                      View all →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.topOpportunities.slice(0, 6).map((o) => (
                      <div key={o.refId} className="py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <BilingualText ru={o.labelRu} en={o.labelEn} compact />
                          <div className="flex items-center gap-2 shrink-0">
                            <ScoreBadge item={o} />
                            <MockBadge isMock={o.isMock} />
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {o.details?.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Top Demanding Products */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-semibold">
                    <ShoppingBag className="h-4 w-4 text-ozon-500" />
                    Top Demanding Products (Reviews Growth Proxy)
                  </h2>
                  <button
                    onClick={() => onNavigate('products')}
                    className="text-xs font-medium text-ozon-600 hover:underline dark:text-blue-400"
                  >
                    View all →
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {data.topDemandingProducts.slice(0, 6).map((p) => (
                    <div
                      key={p.refId}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <BilingualText ru={p.labelRu} en={p.labelEn} />
                        <MockBadge isMock={p.isMock} />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold">
                          {p.details?.latestPrice ? `${p.details.latestPrice} ₽` : '—'} · ★{' '}
                          {p.details?.latestRating ?? '—'} · {p.details?.latestReviews ?? 0} reviews
                        </span>
                        <div className="flex items-center gap-2">
                          <DeltaBadge delta={p.delta} unit=" rev" />
                          <ScoreBadge item={p} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
