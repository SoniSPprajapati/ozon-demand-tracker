import { parse } from 'csv-parse/sync';
import { DATA_SOURCES } from '../../config/constants.js';

const PRODUCT_ID_ALIASES = ['ozon_id', 'product_id', 'sku', 'id', 'артикул', 'код товара', 'ozon sku id'];
const TITLE_ALIASES = ['title', 'name', 'product_name', 'название', 'товар', 'наименование', 'название товара'];
const CATEGORY_ALIASES = ['category', 'категория'];
const PRICE_ALIASES = ['price', 'цена', 'текущая цена'];
const RATING_ALIASES = ['rating', 'рейтинг', 'оценка'];
const REVIEWS_ALIASES = ['reviews', 'reviews_count', 'отзывы', 'количество отзывов'];
const POSITION_ALIASES = ['position', 'rank', 'позиция', 'место в поиске'];
const QUERY_ALIASES = ['query', 'search_query', 'поисковый запрос', 'запрос'];
const URL_ALIASES = ['url', 'link', 'ссылка'];
const DATE_ALIASES = ['date', 'дата'];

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

function parseNumber(val, fallback = null) {
  if (val === undefined || val === null || String(val).trim() === '') return fallback;
  const cleaned = String(val)
    .replace(/\s+/g, '')
    .replace(/₽|руб\.?/gi, '')
    .replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Parses and strictly validates an Ozon Seller Analytics CSV export.
 * Required columns: product_id/sku/артикул + title/название + price/цена.
 * Optional: category, rating, reviews_count, position, query, url, date.
 */
export function parseOzonSellerCsv(bufferOrString, { defaultDate = new Date().toISOString().slice(0, 10) } = {}) {
  const raw = (typeof bufferOrString === 'string' ? bufferOrString : bufferOrString.toString('utf8')).replace(/^\uFEFF/, '').trim();
  if (!raw) {
    return {
      valid: false,
      rows: [],
      errors: ['Uploaded CSV file is empty.'],
      expectedFormat: 'Required columns: product_id (or sku/артикул), title (or название), price (or цена).',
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
      expectedFormat: 'Valid UTF-8 CSV/TSV with header row.',
    };
  }

  if (!records || records.length === 0) {
    return {
      valid: false,
      rows: [],
      errors: ['CSV contains headers but no data rows.'],
    };
  }

  const headers = Object.keys(records[0]);
  const idCol = findColumn(headers, PRODUCT_ID_ALIASES);
  const titleCol = findColumn(headers, TITLE_ALIASES);
  const priceCol = findColumn(headers, PRICE_ALIASES);
  const categoryCol = findColumn(headers, CATEGORY_ALIASES);
  const ratingCol = findColumn(headers, RATING_ALIASES);
  const reviewsCol = findColumn(headers, REVIEWS_ALIASES);
  const positionCol = findColumn(headers, POSITION_ALIASES);
  const queryCol = findColumn(headers, QUERY_ALIASES);
  const urlCol = findColumn(headers, URL_ALIASES);
  const dateCol = findColumn(headers, DATE_ALIASES);

  const missing = [];
  if (!idCol) missing.push('product_id / sku / артикул');
  if (!titleCol) missing.push('title / название');
  if (!priceCol) missing.push('price / цена');

  if (missing.length > 0) {
    return {
      valid: false,
      rows: [],
      errors: [`Missing required column(s): ${missing.join(', ')}. Found headers: [${headers.join(', ')}]`],
      expectedFormat:
        'Required: product_id (or sku/артикул), title (or название), price (or цена). Optional: category, rating, reviews_count, position, query, url, date.',
    };
  }

  const validRows = [];
  const errors = [];

  records.forEach((rec, idx) => {
    const rowNum = idx + 2;
    const ozonProductId = String(rec[idCol] || '').trim();
    const titleRu = String(rec[titleCol] || '').trim();
    const price = parseNumber(rec[priceCol]);
    const rating = ratingCol ? parseNumber(rec[ratingCol], 0) : 0;
    const reviewsCount = reviewsCol ? parseNumber(rec[reviewsCol], 0) : 0;
    const position = positionCol ? parseNumber(rec[positionCol], idx + 1) : idx + 1;

    if (!ozonProductId) {
      errors.push(`Row ${rowNum}: missing product_id / SKU.`);
      return;
    }
    if (!titleRu) {
      errors.push(`Row ${rowNum} (ID ${ozonProductId}): empty title.`);
      return;
    }
    if (price === null || Number.isNaN(price) || price < 0) {
      errors.push(`Row ${rowNum} (ID ${ozonProductId}): invalid price "${rec[priceCol]}".`);
      return;
    }
    if (Number.isNaN(rating) || rating < 0 || rating > 5) {
      errors.push(`Row ${rowNum} (ID ${ozonProductId}): rating "${rec[ratingCol]}" must be between 0 and 5.`);
      return;
    }
    if (Number.isNaN(reviewsCount) || reviewsCount < 0) {
      errors.push(`Row ${rowNum} (ID ${ozonProductId}): reviews_count "${rec[reviewsCol]}" must be >= 0.`);
      return;
    }
    if (Number.isNaN(position) || position < 1) {
      errors.push(`Row ${rowNum} (ID ${ozonProductId}): position "${rec[positionCol]}" must be >= 1.`);
      return;
    }

    const date = dateCol && rec[dateCol] ? String(rec[dateCol]).trim().slice(0, 10) : defaultDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.push(`Row ${rowNum} (ID ${ozonProductId}): invalid date "${rec[dateCol]}". Expected YYYY-MM-DD.`);
      return;
    }

    const url =
      urlCol && rec[urlCol]
        ? String(rec[urlCol]).trim()
        : `https://www.ozon.ru/product/${encodeURIComponent(ozonProductId)}/`;

    validRows.push({
      ozonProductId,
      titleRu,
      categoryName: categoryCol ? String(rec[categoryCol] || '').trim() : '',
      price,
      rating,
      reviewsCount: Math.round(reviewsCount),
      position: Math.round(position),
      queryRu: queryCol ? String(rec[queryCol] || '').trim() : '',
      url,
      date,
      source: DATA_SOURCES.CSV_OZON_SELLER,
      isMock: false,
    });
  });

  return {
    valid: validRows.length > 0 && errors.length === 0,
    partialValid: validRows.length > 0,
    rows: validRows,
    errors,
    detectedColumns: { idCol, titleCol, priceCol, categoryCol, ratingCol, reviewsCol, positionCol, queryCol, dateCol, delimiter },
  };
}

export const OZON_SELLER_SAMPLE_CSV = [
  'product_id,title,category,price,rating,reviews_count,position,query,date',
  '88421011,Крем для лица с пантенолом и церамидами 50 мл,Уход за лицом,640,4.9,145,2,крем для лица увлажняющий,2026-12-03',
  '88421025,Травяной чай Сибирский с чабрецом и мятой 150 г,Травяные чаи и сборы,340,4.8,89,3,травяной чай алтайский сбор,2026-12-03',
  '88421099,Свеча соевая ароматическая Лаванда и кедр,Свечи и ароматы для дома,590,4.9,52,1,ароматическая свеча из соевого воска,2026-12-03',
].join('\n');
