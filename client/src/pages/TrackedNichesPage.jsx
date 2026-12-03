import React, { useState } from 'react';
import { Bookmark, Plus, Trash2 } from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { BilingualText, MockBadge, ScoreBadge } from '../components/Badges';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';

export function TrackedNichesPage({ realOnly }) {
  const [newKeyword, setNewKeyword] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedKeyword, setSelectedKeyword] = useState(null);
  const [gtWindow, setGtWindow] = useState('7d');

  const { data: configData, reload: reloadConfig } = useAsync(() => api.getConfig(), []);
  const { data, loading, error, reload } = useAsync(
    () => api.getTrackedNiches(realOnly ? { isMock: 'false' } : {}),
    [realOnly]
  );

  const niches = data?.niches || [];
  const activeNiche =
    niches.find((n) => n.keyword === selectedKeyword) || niches[0] || null;
  const activeGtSeries =
    gtWindow === '90d'
      ? activeNiche?.googleTrends?.window90d
      : activeNiche?.googleTrends?.window7d;

  async function handleAddNiche(e) {
    e.preventDefault();
    const kw = newKeyword.trim();
    if (!kw) return;
    setSaving(true);
    try {
      const current = configData?.trackedNiches || [];
      await api.updateConfig({ trackedNiches: [...current, kw] });
      setNewKeyword('');
      await api.triggerWorkerRun({ forceMock: true, forceAll: false, days: 7 });
      reloadConfig();
      reload();
      setSelectedKeyword(kw);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveNiche(kw) {
    setSaving(true);
    try {
      const next = (configData?.trackedNiches || []).filter((item) => item !== kw);
      await api.updateConfig({ trackedNiches: next });
      reloadConfig();
      reload();
      if (selectedKeyword === kw) setSelectedKeyword(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <Bookmark className="h-5 w-5 text-ozon-500" />
            Tracked Niches (Daily High-Priority)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Keywords here are scanned every day with highest priority.
          </p>
        </div>

        <form onSubmit={handleAddNiche} className="flex items-center gap-2">
          <input
            type="text"
            value={newKeyword}
            onChange={(e) => setNewKeyword(e.target.value)}
            placeholder="e.g. крем для лица"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={saving || !newKeyword.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-ozon-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-ozon-600 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Niche
          </button>
        </form>
      </div>

      {loading && <LoadingState message="Loading tracked niches history..." />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {!loading && !error && niches.length === 0 && (
        <EmptyState
          title="No tracked niches configured"
          description="Add a Russian niche keyword above to monitor it daily."
        />
      )}

      {!loading && !error && niches.length > 0 && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Niche Selector List */}
          <div className="lg:col-span-4 space-y-2">
            {niches.map((n) => {
              const isSelected = activeNiche?.keyword === n.keyword;
              return (
                <div
                  key={n.keyword}
                  onClick={() => setSelectedKeyword(n.keyword)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3.5 transition ${
                    isSelected
                      ? 'border-ozon-500 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div>
                    <div className="font-semibold">{n.keyword}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                      <span>{n.daysAvailable} days history</span>
                      <MockBadge isMock={n.isMock} />
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveNiche(n.keyword);
                    }}
                    title="Remove tracked niche"
                    className="rounded-md p-1.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Active Niche History Chart & Details */}
          <div className="lg:col-span-8 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {activeNiche && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-bold">Niche History: {activeNiche.keyword}</h2>
                    <p className="text-xs text-slate-500">{activeNiche.estimateNotice}</p>
                  </div>
                  <MockBadge isMock={activeNiche.isMock} />
                </div>

                {activeNiche.history.length < 2 ? (
                  <div className="rounded-lg bg-slate-100 p-4 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <strong>insufficient data:</strong> Fewer than 2 days of Ozon/CSV snapshots for "{activeNiche.keyword}".
                  </div>
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={activeNiche.history}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="right" orientation="right" reversed tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="totalReviews"
                          name="Total Reviews (Proxy)"
                          stroke="#005bff"
                          strokeWidth={2}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="avgQueryPosition"
                          name="Avg Query Rank (Lower=Better)"
                          stroke="#10b981"
                          strokeWidth={2}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Google Trends (geo=RU) 7d / 90d Relative Index */}
                <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3 dark:border-sky-900/60 dark:bg-sky-950/20">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span>Google Trends Interest Over Time (geo=RU)</span>
                        <MockBadge isMock={false} source="google_trends" />
                      </div>
                      <div className="text-[11px] text-sky-700 dark:text-sky-300">
                        {activeNiche.googleTrends?.label || 'Google Trends - relative index, not search volume'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                      <button
                        onClick={() => setGtWindow('7d')}
                        className={`rounded px-2 py-0.5 font-medium ${gtWindow === '7d' ? 'bg-sky-600 text-white' : ''}`}
                      >
                        7 Days
                      </button>
                      <button
                        onClick={() => setGtWindow('90d')}
                        className={`rounded px-2 py-0.5 font-medium ${gtWindow === '90d' ? 'bg-sky-600 text-white' : ''}`}
                      >
                        90 Days
                      </button>
                    </div>
                  </div>
                  {activeGtSeries?.points?.length >= 2 ? (
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={activeGtSeries.points}>
                          <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                          <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(val) => [`${val}/100`, 'Google Trends Relative Index']} />
                          <Line
                            type="monotone"
                            dataKey="value"
                            name="Relative Index (0-100)"
                            stroke="#0284c7"
                            strokeWidth={2}
                            dot={gtWindow === '7d'}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">
                      No cached Google Trends {gtWindow} data yet for "{activeNiche.keyword}". Click "Sync GT" on Overview to fetch.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                      Matching Queries ({activeNiche.queries.length})
                    </h3>
                    <div className="space-y-2">
                      {activeNiche.queries.map((q) => (
                        <div key={q.textRu} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-950/60">
                          <BilingualText ru={q.textRu} en={q.textEn} compact />
                          <ScoreBadge item={q} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                      Matching Products ({activeNiche.products.length})
                    </h3>
                    <div className="space-y-2">
                      {activeNiche.products.map((p) => (
                        <div key={p.ozonProductId} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-950/60">
                          <BilingualText ru={p.titleRu} en={p.titleEn} compact />
                          <ScoreBadge item={p} />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
