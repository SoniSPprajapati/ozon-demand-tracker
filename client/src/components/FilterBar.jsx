import React from 'react';
import { Download, Search } from 'lucide-react';
import { api } from '../api/client';

export function FilterBar({
  filters,
  onChange,
  exportType,
  showSort = true,
  showSourceFilter = true,
  extraControls = null,
}) {
  const update = (patch) => onChange({ ...filters, ...patch });

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={filters.search || ''}
          onChange={(e) => update({ search: e.target.value })}
          placeholder="Search Russian or English..."
          className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-9 pr-3 text-sm focus:border-ozon-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
        />
      </div>

      <div className="flex items-center gap-1.5 text-xs">
        <label className="text-slate-500 dark:text-slate-400">From</label>
        <input
          type="date"
          value={filters.dateFrom || ''}
          onChange={(e) => update({ dateFrom: e.target.value })}
          className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        />
        <label className="text-slate-500 dark:text-slate-400">To</label>
        <input
          type="date"
          value={filters.dateTo || ''}
          onChange={(e) => update({ dateTo: e.target.value })}
          className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        />
      </div>

      {showSourceFilter && (
        <select
          value={filters.isMock ?? ''}
          onChange={(e) => update({ isMock: e.target.value })}
          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">All Sources (Real + Mock)</option>
          <option value="false">Real / CSV Only</option>
          <option value="true">Mock Only</option>
        </select>
      )}

      {showSort && (
        <select
          value={filters.sort || 'score_desc'}
          onChange={(e) => update({ sort: e.target.value })}
          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="score_desc">Score: High → Low</option>
          <option value="score_asc">Score: Low → High</option>
          <option value="delta_desc">Delta: Highest Gain</option>
          <option value="date_desc">Date: Latest</option>
        </select>
      )}

      {extraControls}

      {exportType && (
        <a
          href={api.getExportCsvUrl(exportType, filters)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </a>
      )}
    </div>
  );
}
