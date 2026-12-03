import React, { useState } from 'react';
import { Activity, Database, FileSpreadsheet, FlaskConical, Globe, Play, RefreshCw, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';

export function GlobalMockBanner({ status, realOnly }) {
  if (realOnly) {
    return (
      <div className="border-b border-emerald-300 bg-emerald-50 px-4 py-2 text-xs text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <span>
            <strong>REAL DATA ONLY MODE:</strong> Mock records (<code>isMock=true</code>) are hidden across the dashboard. Showing Google Trends (geo=RU) and CSV imports only.
          </span>
          <span className="font-medium">Google Trends = relative index, not search volume</span>
        </div>
      </div>
    );
  }

  const mockCount = status?.stats?.mockProducts || 0;
  if (!mockCount && !status?.adapters?.mock?.enabled) return null;

  return (
    <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong>MOCK DATA ACTIVE:</strong> Live Ozon scraping is disabled (
            <code>ENABLE_OZON_LIVE=false</code>). Rows marked with a{' '}
            <span className="rounded bg-amber-200 px-1.5 py-0.5 font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-200">
              MOCK DATA
            </span>{' '}
            badge are simulated for testing. Upload Yandex Wordstat or Ozon Seller CSVs for real non-mock data.
          </span>
        </div>
        <span className="font-medium">
          All scores are <strong>ESTIMATES</strong> (no exact Ozon search volume)
        </span>
      </div>
    </div>
  );
}

export function StatusPanels({ status, onRefresh }) {
  const [busyAction, setBusyAction] = useState(null);
  const [actionMessage, setActionMessage] = useState('');

  if (!status) return null;

  const { adapters, lastRun, scheduler, stats } = status;

  async function handleRunMockScan() {
    setBusyAction('scan');
    setActionMessage('');
    try {
      const res = await api.triggerWorkerRun({ forceMock: true, forceAll: true, days: 7 });
      setActionMessage(
        `Scan finished (${res.runLog?.status}): ${res.runLog?.counts?.queriesSaved ?? 0} queries, ${res.runLog?.counts?.productsSaved ?? 0} products.`
      );
      onRefresh?.();
    } catch (err) {
      setActionMessage(`Error: ${err.message}`);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRecompute() {
    setBusyAction('recompute');
    setActionMessage('');
    try {
      const res = await api.recomputeTrends();
      setActionMessage(`Recomputed ${res.totalWritten} trend records for ${res.date}.`);
      onRefresh?.();
    } catch (err) {
      setActionMessage(`Error: ${err.message}`);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSyncGoogleTrends() {
    setBusyAction('gt');
    setActionMessage('');
    try {
      const res = await api.syncGoogleTrends(false);
      setActionMessage(
        `Google Trends RU synced: ${res.dailySaved} daily RSS (${res.dailyCached ? 'cached' : 'fresh'}), ${res.interestSaved} interest series (${res.cachedHits} cached).`
      );
      onRefresh?.();
    } catch (err) {
      setActionMessage(`Google Trends: ${err.message}`);
      onRefresh?.();
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Data-Source Status Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Database className="h-4 w-4 text-ozon-500" />
            Data-Source Adapters Status
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Translator: <strong>{adapters?.translator?.provider}</strong> ({stats?.cachedTranslations ?? 0} cached)
          </span>
        </div>

        <div className="mt-3 space-y-2 text-xs">
          {/* Google Trends RU Adapter */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="h-4 w-4 shrink-0 text-sky-600" />
              <div className="min-w-0">
                <div className="font-medium">Google Trends (geo=RU, hl=ru)</div>
                <div className="truncate text-slate-500 dark:text-slate-400">
                  Daily RSS: {stats?.googleTrendsDailyCount ?? 0} · Interest series: {stats?.googleTrendsInterestCount ?? 0}
                  {adapters?.googleTrends?.lastError ? ` · Error: ${adapters.googleTrends.lastError}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleSyncGoogleTrends}
                disabled={busyAction !== null}
                className="rounded border border-sky-300 bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300"
              >
                {busyAction === 'gt' ? 'Syncing...' : 'Sync GT'}
              </button>
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold uppercase ${
                  adapters?.googleTrends?.status === 'live' || adapters?.googleTrends?.status === 'ready'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : adapters?.googleTrends?.status === 'rate_limited' || adapters?.googleTrends?.status === 'error'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {adapters?.googleTrends?.status || 'ready'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-slate-500" />
              <div>
                <div className="font-medium">Ozon Live Adapter</div>
                <div className="text-slate-500 dark:text-slate-400">
                  Proxy configured: {adapters?.ozonLive?.proxyConfigured ? `Yes (${adapters.ozonLive.proxyCount})` : 'No'}
                </div>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                adapters?.ozonLive?.enabled
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {adapters?.ozonLive?.enabled ? 'LIVE ENABLED' : 'DISABLED (Safe Default)'}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <div>
                <div className="font-medium">CSV Import Adapters (Wordstat &amp; Ozon Seller)</div>
                <div className="text-slate-500 dark:text-slate-400">
                  Real products in DB: {stats?.realProducts ?? 0}
                </div>
              </div>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              READY (CSV)
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-amber-600" />
              <div>
                <div className="font-medium">Mock Ozon Adapter</div>
                <div className="text-slate-500 dark:text-slate-400">
                  Mock products in DB: {stats?.mockProducts ?? 0} (flagged <code>isMock=true</code>)
                </div>
              </div>
            </div>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-300">
              {adapters?.mock?.enabled ? 'ACTIVE (MOCK)' : 'DISABLED'}
            </span>
          </div>
        </div>
      </div>

      {/* Worker Status Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="h-4 w-4 text-ozon-500" />
            Worker &amp; Cron Status
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRunMockScan}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1 rounded-lg bg-ozon-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-ozon-600 disabled:opacity-50"
            >
              <Play className="h-3 w-3" />
              {busyAction === 'scan' ? 'Running...' : 'Run Mock Scan'}
            </button>
            <button
              onClick={handleRecompute}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3 w-3 ${busyAction === 'recompute' ? 'animate-spin' : ''}`} />
              Recompute Trends
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="text-slate-500 dark:text-slate-400">Last Run</div>
            <div className="mt-0.5 font-semibold">
              {lastRun?.startedAt ? new Date(lastRun.startedAt).toLocaleString() : 'Never'}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="text-slate-500 dark:text-slate-400">Status / Trigger</div>
            <div className="mt-0.5 font-semibold capitalize">
              {lastRun ? `${lastRun.status} (${lastRun.trigger})` : 'Idle'}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="text-slate-500 dark:text-slate-400">Saved (Q / P)</div>
            <div className="mt-0.5 font-semibold">
              {lastRun?.counts?.queriesSaved ?? 0} / {lastRun?.counts?.productsSaved ?? 0}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-950/60">
            <div className="text-slate-500 dark:text-slate-400">Blocked / Errors</div>
            <div className="mt-0.5 flex items-center gap-1 font-semibold">
              {(lastRun?.counts?.blockedRequests ?? 0) > 0 && (
                <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
              )}
              {lastRun?.counts?.blockedRequests ?? 0} / {lastRun?.counts?.errors ?? 0}
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Cron: <code>{scheduler?.cronSchedule}</code> ({scheduler?.cronEnabled ? 'Active' : 'Off'})
          </span>
          {actionMessage && (
            <span className="font-medium text-ozon-600 dark:text-blue-400">{actionMessage}</span>
          )}
        </div>
      </div>
    </div>
  );
}
