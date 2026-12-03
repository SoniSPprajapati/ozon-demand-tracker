import React, { useEffect, useState } from 'react';
import { Plus, Save, Settings as SettingsIcon, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { ErrorState, LoadingState } from '../components/StateViews';
import { BilingualText } from '../components/Badges';

export function SettingsPage({ onConfigSaved }) {
  const { data: config, loading, error, reload } = useAsync(() => api.getConfig(), []);
  const { data: catData, reload: reloadCats } = useAsync(() => api.getCategories(), []);
  const { data: runsData, reload: reloadRuns } = useAsync(() => api.getWorkerRuns(), []);

  const [keywords, setKeywords] = useState([]);
  const [newKw, setNewKw] = useState('');
  const [weights, setWeights] = useState({});
  const [saving, setSaving] = useState(false);
  const [deletingMock, setDeletingMock] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (config) {
      setKeywords(config.excludeKeywords || []);
      setWeights(config.trendWeights || {});
    }
  }, [config]);

  async function handleSaveAll() {
    setSaving(true);
    setMsg('');
    try {
      await api.updateConfig({ excludeKeywords: keywords, trendWeights: weights });
      const recomputed = await api.recomputeTrends();
      setMsg(`Saved settings and recomputed ${recomputed.totalWritten} trend records.`);
      reload();
      reloadRuns();
      onConfigSaved?.();
    } catch (err) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAllMock() {
    if (!window.confirm('Delete all mock records (isMock=true) from MongoDB? Real CSV and Google Trends data will be kept.')) {
      return;
    }
    setDeletingMock(true);
    setMsg('');
    try {
      const res = await api.deleteAllMockData();
      setMsg(
        `Deleted mock data (categories: ${res.deleted.categories}, queries: ${res.deleted.queries}, products: ${res.deleted.products}, trends: ${res.deleted.trends}).`
      );
      reloadCats();
      reloadRuns();
      onConfigSaved?.();
    } catch (err) {
      setMsg(`Error: ${err.message}`);
    } finally {
      setDeletingMock(false);
    }
  }

  async function handleToggleCategory(cat) {
    await api.updateCategory(cat.ozonId, { isExcluded: !cat.isExcluded });
    await api.recomputeTrends();
    reloadCats();
    onConfigSaved?.();
  }

  function addKeyword(e) {
    e.preventDefault();
    const k = newKw.trim();
    if (!k || keywords.includes(k)) return;
    setKeywords([...keywords, k]);
    setNewKw('');
  }

  if (loading) return <LoadingState message="Loading configuration..." />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <SettingsIcon className="h-5 w-5 text-ozon-500" />
            Settings, Filters &amp; Trend Weights
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure two-level exclusions, minimum baseline thresholds, and trend weights without code edits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {msg && <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{msg}</span>}
          <button
            onClick={handleDeleteAllMock}
            disabled={deletingMock || saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deletingMock ? 'Deleting Mock...' : 'Delete all mock data'}
          </button>
          <button
            onClick={handleSaveAll}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ozon-500 px-4 py-2 text-sm font-medium text-white hover:bg-ozon-600 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save & Recompute'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Level 2 Exclude Keywords */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">Level 2: Exclude Keywords ({keywords.length})</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Items matching these keywords in RU or EN are filtered out even inside included categories.
          </p>

          <form onSubmit={addKeyword} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newKw}
              onChange={(e) => setNewKw(e.target.value)}
              placeholder="e.g. dashcam, смарт-часы"
              className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white dark:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1.5 max-h-56 overflow-y-auto">
            {keywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs dark:bg-slate-800"
              >
                {kw}
                <button
                  onClick={() => setKeywords(keywords.filter((x) => x !== kw))}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Level 1 Exclude Categories */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold">Level 1: Category Include / Exclude Flags</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Click a badge to immediately toggle category exclusion in MongoDB.
          </p>
          <div className="mt-3 max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {(catData?.categories || []).map((cat) => (
              <div key={cat.ozonId} className="flex items-center justify-between py-2 text-xs">
                <BilingualText ru={cat.nameRu} en={cat.nameEn} compact />
                <button
                  onClick={() => handleToggleCategory(cat)}
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
                    cat.isExcluded
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  }`}
                >
                  {cat.isExcluded ? 'Excluded' : 'Included'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tunable Trend Weights & Thresholds */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold">Trend Weights &amp; Confidence Thresholds</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          See <code>TRENDS.md</code> for full formulas. Items below <code>minReviewsForGrowth</code> or{' '}
          <code>minShowsForGrowth</code> are labeled <strong>low confidence</strong> instead of showing noisy % growth.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(weights).map(([key, val]) => (
            <label key={key} className="flex flex-col gap-1 rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-950/60">
              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">{key}</span>
              <input
                type="number"
                step="0.05"
                value={val}
                onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })}
                className="rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Worker Run Logs */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-semibold">Recent Worker &amp; Import Run History</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
            <thead className="bg-slate-50 text-left uppercase text-slate-500 dark:bg-slate-950/60">
              <tr>
                <th className="px-3 py-2">Started</th>
                <th className="px-3 py-2">Trigger / Adapter</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Counts (Q / P / Excl / Blk)</th>
                <th className="px-3 py-2">Notes / Errors</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(runsData?.runs || []).map((r) => (
                <tr key={r._id}>
                  <td className="px-3 py-2 whitespace-nowrap">{new Date(r.startedAt).toLocaleString()}</td>
                  <td className="px-3 py-2">{r.trigger} / <code>{r.adapterUsed}</code></td>
                  <td className="px-3 py-2 font-semibold capitalize">{r.status}</td>
                  <td className="px-3 py-2">
                    {r.counts?.queriesSaved ?? 0} / {r.counts?.productsSaved ?? 0} /{' '}
                    {r.counts?.skippedExcluded ?? 0} / {r.counts?.blockedRequests ?? 0}
                  </td>
                  <td className="px-3 py-2 text-slate-500">
                    {r.errorMessages?.length ? r.errorMessages.join('; ') : r.notes || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
