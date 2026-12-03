import { parse } from 'csv-parse/sync';
import { DATA_SOURCES } from '../../config/constants.js';

const PHRASE_ALIASES = ['phrase', 'query', 'keyword', 'запрос', 'ключевая фраза', 'ключевое слово', 'поисковый запрос'];
const SHOWS_ALIASES = ['shows', 'impressions', 'volume', 'frequency', 'показы', 'частотность', 'число запросов', 'запросов в месяц'];
const CATEGORY_ALIASES = ['category', 'categoryid', 'категория'];
const DATE_ALIASES = ['date', 'дата', 'месяц', 'период'];

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const counts = {
    ';': (firstLine.match(/;/g) || []).length,
    '\t': (firstLine.match(/\t/g) || []).length,
    ',': (firstLine.match(/,/g) || []).length,
  };
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

function normalizeKey(key) {
  return String(key || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase();
}

function findColumn(headers, aliases) {
  return headers.find((h) => aliases.includes(normalizeKey(h))) || null;
}

/**
 * Parses and strictly validates a Yandex Wordstat CSV/TSV export.
 * Expected columns: phrase/запрос + shows/показы (plus optional category, date).
 */
export function parseWordstatCsv(bufferOrString, { defaultDate = new Date().toISOString().slice(0, 10) } = {}) {
  const raw = (typeof bufferOrString === 'string' ? bufferOrString : bufferOrString.toString('utf8')).replace(/^\uFEFF/, '').trim();
  if (!raw) {
    return {
      valid: false,
      rows: [],
      errors: ['Uploaded CSV file is empty.'],
      expectedFormat: 'Required columns: phrase (or запрос) and shows (or показы). Optional: category, date.',
    };
  }

  const delimiter = detectDelimiter(raw);
  let records;
  try {
    records = parse(raw, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      delimiter,
      relax_column_count: false,
    });
  } catch (err) {
    return {
      valid: false,
      rows: [],
      errors: [`CSV syntax error: ${err.message}`],
      expectedFormat: 'Valid UTF-8 CSV/TSV with header row: phrase,shows[,category,date]',
    };
  }

  if (!records || records.length === 0) {
    return {
      valid: false,
      rows: [],
      errors: ['CSV contains headers but no data rows.'],
      expectedFormat: 'Include at least 1 query row with phrase and shows.',
    };
  }

  const headers = Object.keys(records[0]);
  const phraseCol = findColumn(headers, PHRASE_ALIASES);
  const showsCol = findColumn(headers, SHOWS_ALIASES);
  const categoryCol = findColumn(headers, CATEGORY_ALIASES);
  const dateCol = findColumn(headers, DATE_ALIASES);

  const missingCols = [];
  if (!phraseCol) missingCols.push('phrase / запрос');
  if (!showsCol) missingCols.push('shows / показы');

  if (missingCols.length > 0) {
    return {
      valid: false,
      rows: [],
      errors: [
        `Missing required column(s): ${missingCols.join(', ')}. Found headers: [${headers.join(', ')}]`,
      ],
      expectedFormat: 'Required columns: phrase (or запрос), shows (or показы). Optional: category, date.',
    };
  }

  const validRows = [];
  const errors = [];

  records.forEach((rec, idx) => {
    const rowNum = idx + 2; // 1-indexed + header
    const textRu = String(rec[phraseCol] || '').trim();
    const rawShows = String(rec[showsCol] || '')
      .replace(/\s+/g, '')
      .replace(/,/g, '');
    const shows = Number(rawShows);

    if (!textRu) {
      errors.push(`Row ${rowNum}: empty search phrase.`);
      return;
    }
    if (!Number.isFinite(shows) || shows < 0) {
      errors.push(`Row ${rowNum} ("${textRu}"): invalid shows/impressions value "${rec[showsCol]}". Must be a non-negative number.`);
      return;
    }

    const rowDate = dateCol && rec[dateCol] ? String(rec[dateCol]).trim().slice(0, 10) : defaultDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rowDate)) {
      errors.push(`Row ${rowNum} ("${textRu}"): invalid date "${rec[dateCol]}". Expected YYYY-MM-DD.`);
      return;
    }

    validRows.push({
      textRu,
      shows: Math.round(shows),
      categoryName: categoryCol ? String(rec[categoryCol] || '').trim() : '',
      date: rowDate,
      source: DATA_SOURCES.CSV_WORDSTAT,
      isMock: false,
    });
  });

  // Assign relative rank by shows descending per date
  const byDate = new Map();
  for (const row of validRows) {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date).push(row);
  }
  for (const group of byDate.values()) {
    group.sort((a, b) => b.shows - a.shows);
    group.forEach((row, i) => {
      row.position = i + 1;
    });
  }

  return {
    valid: validRows.length > 0 && errors.length === 0,
    partialValid: validRows.length > 0,
    rows: validRows,
    errors,
    detectedColumns: { phraseCol, showsCol, categoryCol, dateCol, delimiter },
  };
}

export const WORDSTAT_SAMPLE_CSV = [
  'phrase,shows,category,date',
  'крем для лица с церамидами,18400,Уход за лицом,2026-12-03',
  'травяной чай алтайский сбор,12900,Травяные чаи и сборы,2026-12-03',
  'магнитный конструктор для детей,24500,Развивающие игрушки,2026-12-03',
  'ароматическая свеча из соевого воска,9600,Свечи и ароматы для дома,2026-12-03',
].join('\n');

function escapeCsvCell(val) {
  const s = String(val ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Converts raw copy-pasted text from wordstat.yandex.ru (query + count per line)
 * into normalized rows and standard CSV text with clear per-line validation errors.
 */
export function parseWordstatRawText(
  rawText,
  { categoryName = '', date = new Date().toISOString().slice(0, 10) } = {}
) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rawLines = text.split(/\r?\n/);
  const errors = [];
  const rows = [];

  if (!text.trim()) {
    return {
      valid: false,
      rows: [],
      errors: ['Pasted text is empty. Paste one query and search count per line (e.g. "крем для лица\t18 400").'],
      csvText: '',
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return {
      valid: false,
      rows: [],
      errors: [`Invalid date "${date}". Expected YYYY-MM-DD.`],
      csvText: '',
    };
  }

  rawLines.forEach((rawLine, idx) => {
    const lineNum = idx + 1;
    // Normalize non-breaking/narrow spaces from Wordstat copy-paste
    const line = rawLine.replace(/[\u00A0\u202F]/g, ' ').trim();
    if (!line) return;

    // Skip common Wordstat header lines if pasted from the table header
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

    // 1. Tab, semicolon, pipe, or explicit dash separator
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
      // 2. Trailing number (supports grouped thousands like "18 400" or "18,400" or "18400")
      const m = line.match(/^(.+?)\s+(\d{1,3}(?:[\s,]\d{3})+|\d+)$/);
      if (m) {
        phrase = m[1].trim();
        countStr = m[2].trim();
      }
    }

    if (!phrase && !countStr) {
      // Check if line is only digits
      if (/^[\d\s,.]+$/.test(line)) {
        errors.push(`Line ${lineNum} ("${line}"): missing search query before the number.`);
      } else {
        errors.push(
          `Line ${lineNum} ("${line}"): missing numeric search count at the end of the line (expected "query<TAB>count" or "query 12345").`
        );
      }
      return;
    }

    // Remove trailing separator artifacts like "-" or "," from phrase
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
      source: DATA_SOURCES.CSV_WORDSTAT,
      isMock: false,
    });
  });

  if (rows.length === 0 && errors.length === 0) {
    errors.push('No data lines found. Paste at least one "query + count" line.');
  }

  // Assign relative position by shows desc
  const sorted = [...rows].sort((a, b) => b.shows - a.shows);
  sorted.forEach((r, i) => {
    r.position = i + 1;
  });

  const csvLines = ['phrase,shows,category,date'];
  for (const r of rows) {
    csvLines.push(
      [r.textRu, r.shows, r.categoryName, r.date].map(escapeCsvCell).join(',')
    );
  }

  return {
    valid: rows.length > 0 && errors.length === 0,
    rows,
    errors,
    csvText: csvLines.join('\n'),
  };
}
