import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import { MockBadge } from '../components/Badges';

const EXAMPLE_RAW_WORDSTAT = [
  'Что искали со словом «крем для лица»\tПоказы в месяц',
  'крем для лица увлажняющий\t18 400',
  'крем для лица с церамидами\t6 520',
  'крем для лица spf 50   9 150',
  'ночной крем для лица — 4 800',
].join('\n');

function escapeCsvCell(val) {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function previewParseWordstatRaw(rawText, categoryName, date) {
  const text = String(rawText || '');
  if (!text.trim()) return { valid: false, rows: [], errors: [], csvText: '' };

  const lines = text.split(/\r?\n/);
  const rows = [];
  const errors = [];

  lines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    const line = rawLine.replace(/[\u00A0\u202F]/g, ' ').trim();
    if (!line) return;

    if (
      idx === 0 &&
      /^(что искали|ключевая фраза|запрос|фраза|phrase|query).*?(показ|shows|частот|count|в месяц)/i.test(
        line
      )
    ) {
      return;
    }

    let phrase = '';
    let countStr = '';

    if (line.includes('\t')) {
      const parts = line.split('\t').map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        countStr = parts[parts.length - 1];
        phrase = parts.slice(0, -1).join(' ');
      }
    } else if (/^.+?[;|—–]\s*[\d\s,.]+$/.test(line)) {
      const m = line.match(/^(.+?)\s*[;|—–]\s*([\d\s,.]+)$/);
      if (m) {
        phrase = m[1].trim();
        countStr = m[2].trim();
      }
    } else {
      const m = line.match(/^(.+?)\s+(\d{1,3}(?:[\s,]\d{3})+|\d+)$/);
      if (m) {
        phrase = m[1].trim();
        countStr = m[2].trim();
      }
    }

    if (!phrase && !countStr) {
      if (/^[\d\s,.]+$/.test(line)) {
        errors.push(`Line ${lineNum} ("${line}"): missing search query before the number.`);
      } else {
        errors.push(
          `Line ${lineNum} ("${line}"): missing numeric search count at the end (expected "query<TAB>count" or "query 12345").`
        );
      }
      return;
    }

    phrase = phrase.replace(/[\s,;—–-]+$/, '').trim();
    if (!phrase) {
      errors.push(`Line ${lineNum}: search query is empty.`);
      return;
    }

    const numericCount = Number(countStr.replace(/[\s,]/g, ''));
    if (!Number.isFinite(numericCount) || numericCount < 0) {
      errors.push(`Line ${lineNum} ("${phrase}"): invalid count "${countStr}".`);
      return;
    }

    rows.push({
      textRu: phrase,
      shows: Math.round(numericCount),
      categoryName: categoryName.trim(),
      date,
    });
  });

  const csvLines = ['phrase,shows,category,date'];
  for (const r of rows) {
    csvLines.push([r.textRu, r.shows, r.categoryName, r.date].map(escapeCsvCell).join(','));
  }

  return {
    valid: rows.length > 0 && errors.length === 0,
    rows,
    errors,
    csvText: csvLines.join('\n'),
  };
}

export function CsvUploadPage({ onImported }) {
  const [importType, setImportType] = useState('wordstat');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [validationError, setValidationError] = useState(null);

  // Raw paste from wordstat.yandex.ru state
  const [rawText, setRawText] = useState('');
  const [rawCategory, setRawCategory] = useState('Уход за лицом');
  const [rawDate, setRawDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [importingRaw, setImportingRaw] = useState(false);

  const rawPreview = useMemo(
    () => previewParseWordstatRaw(rawText, rawCategory, rawDate),
    [rawText, rawCategory, rawDate]
  );

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setResult(null);
    setValidationError(null);
    try {
      const res = await api.uploadCsv(importType, file);
      setResult(res);
      onImported?.();
    } catch (err) {
      setValidationError(err.payload || { errors: [err.message] });
    } finally {
      setUploading(false);
    }
  }

  async function handleImportRaw(e) {
    e.preventDefault();
    setImportingRaw(true);
    setResult(null);
    setValidationError(null);
    try {
      const res = await api.importWordstatRaw({
        rawText,
        categoryName: rawCategory,
        date: rawDate,
      });
      setResult(res);
      onImported?.();
    } catch (err) {
      setValidationError(err.payload || { errors: [err.message] });
    } finally {
      setImportingRaw(false);
    }
  }

  function handleDownloadConvertedCsv() {
    if (!rawPreview.csvText || rawPreview.rows.length === 0) return;
    const blob = new Blob(['\uFEFF' + rawPreview.csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wordstat-converted-${rawDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Quick Paste from wordstat.yandex.ru */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold">
              <ClipboardPaste className="h-5 w-5 text-ozon-500" />
              Quick Paste from wordstat.yandex.ru (Auto-Convert to CSV)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Copy rows directly from <code>wordstat.yandex.ru</code> (query + count per line, tab/space/dash separated) and paste below. We validate and convert them automatically.
            </p>
          </div>
          <MockBadge isMock={false} />
        </div>

        <form onSubmit={handleImportRaw} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Category (optional, RU or EN)</span>
              <input
                type="text"
                value={rawCategory}
                onChange={(e) => setRawCategory(e.target.value)}
                placeholder="e.g. Уход за лицом"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <label className="text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Snapshot Date</span>
              <input
                type="date"
                value={rawDate}
                onChange={(e) => setRawDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setRawText(EXAMPLE_RAW_WORDSTAT);
                  setValidationError(null);
                  setResult(null);
                }}
                className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                Load Example Paste
              </button>
            </div>
          </div>

          <textarea
            rows={6}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setValidationError(null);
            }}
            placeholder={'Paste lines from wordstat.yandex.ru here, e.g.:\nкрем для лица увлажняющий\t18 400\nкрем для лица с церамидами   6 520'}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs focus:border-ozon-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          />

          {/* Live Validation & Preview */}
          {rawText.trim() && rawPreview.errors.length > 0 && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              <div className="font-semibold">Line Validation Issues ({rawPreview.errors.length}):</div>
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {rawPreview.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {rawPreview.rows.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Converted CSV Preview ({rawPreview.rows.length} valid row{rawPreview.rows.length === 1 ? '' : 's'}):
              </div>
              <div className="max-h-40 overflow-y-auto">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-1 pr-3">phrase</th>
                      <th className="py-1 pr-3">shows</th>
                      <th className="py-1 pr-3">category</th>
                      <th className="py-1">date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rawPreview.rows.map((r, i) => (
                      <tr key={i} className="border-b border-slate-100 dark:border-slate-900">
                        <td className="py-1 pr-3 font-medium">{r.textRu}</td>
                        <td className="py-1 pr-3">{r.shows.toLocaleString()}</td>
                        <td className="py-1 pr-3 text-slate-500">{r.categoryName || '—'}</td>
                        <td className="py-1 text-slate-500">{r.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={importingRaw || !rawText.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-ozon-500 px-4 py-2 text-sm font-medium text-white hover:bg-ozon-600 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {importingRaw ? 'Converting & Importing...' : 'Convert & Import Directly'}
            </button>
            <button
              type="button"
              disabled={!rawPreview.valid}
              onClick={handleDownloadConvertedCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download Converted CSV
            </button>
          </div>
        </form>
      </div>

      {/* File Upload for Wordstat CSV & Ozon Seller CSV */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
              Upload CSV / TSV File (Real Non-Mock Data)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload exports from Yandex Wordstat or Ozon Seller Analytics. All imported records are flagged{' '}
              <code>isMock=false</code>, translated RU→EN (cached), filtered, and scored automatically.
            </p>
          </div>
          <MockBadge isMock={false} />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div
            onClick={() => {
              setImportType('wordstat');
              setResult(null);
              setValidationError(null);
            }}
            className={`cursor-pointer rounded-xl border p-4 transition ${
              importType === 'wordstat'
                ? 'border-ozon-500 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">1. Yandex Wordstat CSV</h3>
              <a
                href={api.getSampleTemplateUrl('wordstat')}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-xs font-medium text-ozon-600 hover:underline dark:text-blue-400"
              >
                <Download className="h-3.5 w-3.5" /> Sample CSV
              </a>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              <strong>Required:</strong> <code>phrase</code> (or <code>запрос</code>),{' '}
              <code>shows</code> (or <code>показы</code>)
              <br />
              <strong>Optional:</strong> <code>category</code>, <code>date</code> (YYYY-MM-DD)
            </p>
          </div>

          <div
            onClick={() => {
              setImportType('ozon-seller');
              setResult(null);
              setValidationError(null);
            }}
            className={`cursor-pointer rounded-xl border p-4 transition ${
              importType === 'ozon-seller'
                ? 'border-ozon-500 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">2. Ozon Seller Analytics CSV</h3>
              <a
                href={api.getSampleTemplateUrl('ozon-seller')}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-xs font-medium text-ozon-600 hover:underline dark:text-blue-400"
              >
                <Download className="h-3.5 w-3.5" /> Sample CSV
              </a>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              <strong>Required:</strong> <code>product_id</code> (or <code>sku</code>/<code>артикул</code>),{' '}
              <code>title</code> (or <code>название</code>), <code>price</code> (or <code>цена</code>)
              <br />
              <strong>Optional:</strong> <code>category</code>, <code>rating</code>,{' '}
              <code>reviews_count</code>, <code>position</code>, <code>query</code>, <code>date</code>
            </p>
          </div>
        </div>

        <form onSubmit={handleUpload} className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,.tsv,.txt"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="flex-1 rounded-lg border border-slate-300 bg-slate-50 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ozon-500 file:px-3 file:py-1 file:text-xs file:font-medium file:text-white dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={!file || uploading}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Validating & Importing...' : `Upload ${importType === 'wordstat' ? 'Wordstat' : 'Ozon Seller'} CSV`}
          </button>
        </form>
      </div>

      {/* Server Validation Errors */}
      {validationError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/40">
          <div className="flex items-center gap-2 font-semibold text-rose-900 dark:text-rose-200">
            <AlertTriangle className="h-5 w-5" />
            Wordstat / CSV Format Validation Failed
          </div>
          {validationError.expectedFormat && (
            <p className="mt-1 text-xs text-rose-800 dark:text-rose-300">
              Expected format: {validationError.expectedFormat}
            </p>
          )}
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-800 dark:text-rose-200">
            {(validationError.errors || ['Invalid input']).map((msg, idx) => (
              <li key={idx}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Import Success Summary */}
      {result && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5" />
            Import Successful ({result.adapter}) — Real Data Saved (isMock=false)
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            {result.importedRows !== undefined && (
              <div>Imported Queries: <strong>{result.importedRows}</strong></div>
            )}
            {result.importedProducts !== undefined && (
              <div>Imported Products: <strong>{result.importedProducts}</strong></div>
            )}
            <div>Skipped (Excluded): <strong>{result.skippedExcluded}</strong></div>
            <div>Trends Recomputed: <strong>{result.trendSummary?.totalWritten ?? 0}</strong></div>
          </div>
          {result.validationErrors?.length > 0 && (
            <div className="mt-2 text-xs text-amber-800 dark:text-amber-300">
              Partial warnings: {result.validationErrors.join(' | ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
