/**
 * Default exclusion rules & initial configuration constants.
 * Both excluded categories and exclude keywords remain editable at runtime via MongoDB Config.
 */

export const DEFAULT_EXCLUDED_CATEGORY_NAMES = [
  'Одежда',
  'Clothes',
  'Электроника',
  'Electronics',
  'Обувь',
  'Shoes',
  'Аксессуары и сумки',
  'Accessories & Bags',
  'Ювелирные изделия',
  'Jewelry',
  'Бытовая техника',
  'Home Appliances',
  'Аксессуары для телефонов',
  'Phone Accessories',
];

export const DEFAULT_EXCLUDE_KEYWORDS = [
  // English electronics/excluded items
  'dashcam',
  'fitness tracker',
  'smartphone case',
  'phone case',
  'smartwatch',
  'smart watch',
  'earbuds',
  'headphones',
  'powerbank',
  'power bank',
  'usb cable',
  'charger',
  'bluetooth speaker',
  'tablet',
  'laptop',
  // Russian equivalents
  'видеорегистратор',
  'фитнес-браслет',
  'фитнес браслет',
  'чехол для телефона',
  'чехол на айфон',
  'смарт-часы',
  'беспроводные наушники',
  'повербанк',
  'зарядное устройство',
  'кабель usb',
];

export const DEFAULT_TRACKED_NICHES = [
  'крем для лица',
  'игрушки',
  'травяной чай',
];

export const DEFAULT_SCHEDULER_SETTINGS = {
  trackedNichesIntervalDays: 1,
  highPriorityCategoryIntervalDays: 1,
  mediumCategoryIntervalDays: 3,
  leafCategoryIntervalDays: 7,
  categoryTreeRefreshDays: 7,
  maxProductsPerTarget: 35,
  maxAutocompleteSeedsPerTarget: 5,
};

/**
 * Tunable weights for Phase 2 estimated trend & opportunity scores.
 * Stored in MongoDB Config so they can be adjusted without code edits.
 */
export const DEFAULT_TREND_WEIGHTS = {
  // Rising query weights
  queryRankClimb: 5.0,
  queryConsistency: 1.5,
  queryFreshness: 2.0,
  queryVolumeDelta: 1.0,
  newQueryDaysThreshold: 7,

  // Rising product weights
  productReviewsVelocity: 3.0,
  productReviewsPct: 0.25,
  productRankClimb: 4.0,
  productRatingBonus: 1.5,

  // Minimum baseline thresholds (below -> "low confidence" instead of headline growth %)
  minReviewsForGrowth: 20,
  minShowsForGrowth: 100,

  // Category heat weights
  categoryQueryHeat: 0.45,
  categoryProductHeat: 0.45,
  categoryBreadth: 2.5,

  // Opportunity score weights (high demand + low competition)
  opportunityDemand: 1.0,
  opportunityCompetitionPenalty: 0.65,
  highReviewThreshold: 500,
  compHighReviewShare: 0.45,
  compLogReviews: 0.35,
  compTopEstablishedShare: 0.2,
};

export const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
];

export const DATA_SOURCES = {
  OZON_LIVE: 'ozon_live',
  CSV_WORDSTAT: 'csv_wordstat',
  CSV_OZON_SELLER: 'csv_ozon_seller',
  GOOGLE_TRENDS: 'google_trends',
  MOCK: 'mock',
};

export const GOOGLE_TRENDS_LABEL = 'Google Trends - relative index, not search volume';
