import React, { useState } from 'react';
import { ExternalLink, ShoppingBag, Star } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { BilingualText, DeltaBadge, MockBadge, ScoreBadge } from '../components/Badges';
import { FilterBar } from '../components/FilterBar';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function DemandingProductsPage({ realOnly }) {
  const [filters, setFilters] = useState({
    search: '',
    dateFrom: '',
    dateTo: '',
    isMock: '',
    sort: 'score_desc',
    includeInsufficient: 'true',
  });
  const [selectedProduct, setSelectedProduct] = useState(null);

  const effectiveFilters = realOnly ? { ...filters, isMock: 'false' } : filters;
  const { data, loading, error, reload } = useAsync(
    () => api.getRisingProducts(effectiveFilters),
    [JSON.stringify(effectiveFilters)]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <ShoppingBag className="h-5 w-5 text-ozon-500" />
            Demanding Products
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ranked by estimated reviews growth (sales velocity proxy) &amp; rank improvement. Click a product for its reviews chart.
          </p>
        </div>
        {data && <MockBadge isMock={data.hasMockData} />}
      </div>

      <FilterBar filters={filters} onChange={setFilters} exportType="products" />

      {loading && <LoadingState message="Loading product snapshots & velocity..." />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {!loading && !error && data?.items?.length === 0 && (
        <EmptyState title="No products match your filters" description="Run a mock scan or upload an Ozon Seller CSV." />
      )}

      {!loading && !error && data?.items?.length > 0 && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-950/70">
                <tr>
                  <th className="px-4 py-3">Product (RU / EN)</th>
                  <th className="px-4 py-3">Price / Rating</th>
                  <th className="px-4 py-3">Reviews &amp; Rank</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.items.map((p) => {
                  const isSel = selectedProduct?.refId === p.refId;
                  return (
                    <tr
                      key={`${p.date}-${p.refId}`}
                      onClick={() => setSelectedProduct(p)}
                      className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                        isSel ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          {p.details?.imageUrl && (
                            <img
                              src={p.details.imageUrl}
                              alt=""
                              className="h-11 w-11 shrink-0 rounded-md object-cover border border-slate-200 dark:border-slate-700"
                            />
                          )}
                          <div>
                            <BilingualText ru={p.labelRu} en={p.labelEn} />
                            {p.details?.url && (
                              <a
                                href={p.details.url}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ozon-600 hover:underline dark:text-blue-400"
                              >
                                Open on Ozon <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <div className="font-semibold">{p.details?.latestPrice ?? '—'} ₽</div>
                        <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Star className="h-3 w-3 fill-current" /> {p.details?.latestRating ?? '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <div>{p.details?.latestReviews ?? 0} reviews</div>
                        <div className="flex items-center gap-2">
                          <DeltaBadge delta={p.delta} unit=" rev" />
                          {p.details?.rankImprovement !== undefined && (
                            <DeltaBadge delta={p.details.rankImprovement} unit=" pos" />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <ScoreBadge item={p} />
                      </td>
                      <td className="px-4 py-3">
                        <MockBadge isMock={p.isMock} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Reviews Growth Chart Panel */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold">Reviews &amp; Rank History</h2>
            {!selectedProduct ? (
              <p className="mt-4 text-xs text-slate-500">
                Click any product row to view its daily reviews growth chart.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                <BilingualText ru={selectedProduct.labelRu} en={selectedProduct.labelEn} />
                <div className="flex items-center gap-2">
                  <ScoreBadge item={selectedProduct} />
                  <MockBadge isMock={selectedProduct.isMock} />
                </div>
                {selectedProduct.snapshots?.length >= 2 ? (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={selectedProduct.snapshots}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="reviewsCount"
                          name="Reviews"
                          stroke="#005bff"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="rounded-lg bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Insufficient multi-day snapshots to plot a growth curve.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
