import { DATA_SOURCES } from '../../config/constants.js';

/**
 * MOCK Ozon Adapter.
 * Every record returned by this adapter is explicitly flagged `isMock: true` and `source: 'mock'`.
 * Used for testing trend calculation, category/keyword filtering, translation caching, and UI
 * while live Ozon scraping is blocked/disabled.
 */

const MOCK_CATEGORIES = [
  // Excluded root categories (matching user's scope)
  { ozonId: 'cat-clothes', nameRu: 'Одежда', parentId: null, level: 0, path: ['Одежда'], priority: 'low', isExcluded: true },
  { ozonId: 'cat-electronics', nameRu: 'Электроника', parentId: null, level: 0, path: ['Электроника'], priority: 'low', isExcluded: true },
  { ozonId: 'cat-shoes', nameRu: 'Обувь', parentId: null, level: 0, path: ['Обувь'], priority: 'low', isExcluded: true },
  { ozonId: 'cat-bags', nameRu: 'Аксессуары и сумки', parentId: null, level: 0, path: ['Аксессуары и сумки'], priority: 'low', isExcluded: true },
  { ozonId: 'cat-jewelry', nameRu: 'Ювелирные изделия', parentId: null, level: 0, path: ['Ювелирные изделия'], priority: 'low', isExcluded: true },
  { ozonId: 'cat-appliances', nameRu: 'Бытовая техника', parentId: null, level: 0, path: ['Бытовая техника'], priority: 'low', isExcluded: true },
  { ozonId: 'cat-phone-acc', nameRu: 'Аксессуары для телефонов', parentId: null, level: 0, path: ['Аксессуары для телефонов'], priority: 'low', isExcluded: true },

  // Included categories (2-level hierarchy)
  { ozonId: 'cat-beauty', nameRu: 'Красота и уход', parentId: null, level: 0, path: ['Красота и уход'], priority: 'high', isExcluded: false },
  { ozonId: 'cat-face-care', nameRu: 'Уход за лицом', parentId: 'cat-beauty', level: 1, path: ['Красота и уход', 'Уход за лицом'], priority: 'high', isExcluded: false },
  { ozonId: 'cat-hair-care', nameRu: 'Уход за волосами', parentId: 'cat-beauty', level: 1, path: ['Красота и уход', 'Уход за волосами'], priority: 'medium', isExcluded: false },

  { ozonId: 'cat-health', nameRu: 'Здоровье и травы', parentId: null, level: 0, path: ['Здоровье и травы'], priority: 'high', isExcluded: false },
  { ozonId: 'cat-herbal-tea', nameRu: 'Травяные чаи и сборы', parentId: 'cat-health', level: 1, path: ['Здоровье и травы', 'Травяные чаи и сборы'], priority: 'high', isExcluded: false },

  { ozonId: 'cat-toys', nameRu: 'Игрушки и дети', parentId: null, level: 0, path: ['Игрушки и дети'], priority: 'high', isExcluded: false },
  { ozonId: 'cat-edu-toys', nameRu: 'Развивающие игрушки', parentId: 'cat-toys', level: 1, path: ['Игрушки и дети', 'Развивающие игрушки'], priority: 'high', isExcluded: false },

  { ozonId: 'cat-home', nameRu: 'Дом и декор', parentId: null, level: 0, path: ['Дом и декор'], priority: 'high', isExcluded: false },
  { ozonId: 'cat-candles', nameRu: 'Свечи и ароматы для дома', parentId: 'cat-home', level: 1, path: ['Дом и декор', 'Свечи и ароматы для дома'], priority: 'medium', isExcluded: false },

  { ozonId: 'cat-kitchen', nameRu: 'Кухня и посуда', parentId: null, level: 0, path: ['Кухня и посуда'], priority: 'medium', isExcluded: false },
  { ozonId: 'cat-food', nameRu: 'Продукты питания', parentId: null, level: 0, path: ['Продукты питания'], priority: 'medium', isExcluded: false },
  { ozonId: 'cat-pets', nameRu: 'Товары для животных', parentId: null, level: 0, path: ['Товары для животных'], priority: 'high', isExcluded: false },
  { ozonId: 'cat-auto', nameRu: 'Автотовары', parentId: null, level: 0, path: ['Автотовары'], priority: 'medium', isExcluded: false },
  { ozonId: 'cat-sports', nameRu: 'Спорт и отдых', parentId: null, level: 0, path: ['Спорт и отдых'], priority: 'medium', isExcluded: false },
  { ozonId: 'cat-garden', nameRu: 'Сад и огород', parentId: null, level: 0, path: ['Сад и огород'], priority: 'low', isExcluded: false },
  { ozonId: 'cat-books', nameRu: 'Книги и канцелярия', parentId: null, level: 0, path: ['Книги и канцелярия'], priority: 'low', isExcluded: false },
  { ozonId: 'cat-hobbies', nameRu: 'Хобби и творчество', parentId: null, level: 0, path: ['Хобби и творчество'], priority: 'low', isExcluded: false },
  { ozonId: 'cat-tools', nameRu: 'Инструменты и ремонт', parentId: null, level: 0, path: ['Инструменты и ремонт'], priority: 'low', isExcluded: false },
];

const MOCK_QUERIES_BY_CATEGORY = {
  'cat-face-care': [
    { textRu: 'крем для лица увлажняющий', trendSlope: 'rising_fast', basePos: 5 },
    { textRu: 'крем для лица с церамидами', trendSlope: 'new_rising', basePos: 6 },
    { textRu: 'сыворотка с ниацинамидом', trendSlope: 'rising', basePos: 4 },
    { textRu: 'спф крем для лица 50', trendSlope: 'rising_fast', basePos: 7 },
    { textRu: 'патчи для глаз гидрогелевые', trendSlope: 'steady', basePos: 3 },
  ],
  'cat-hair-care': [
    { textRu: 'маска для волос восстанавливающая', trendSlope: 'rising', basePos: 5 },
    { textRu: 'шампунь без сульфатов', trendSlope: 'steady', basePos: 3 },
    { textRu: 'термозащита для волос спрей', trendSlope: 'rising', basePos: 6 },
  ],
  'cat-herbal-tea': [
    { textRu: 'травяной чай алтайский сбор', trendSlope: 'rising_fast', basePos: 6 },
    { textRu: 'иван чай ферментированный', trendSlope: 'rising', basePos: 4 },
    { textRu: 'чай для сна с ромашкой и мелиссой', trendSlope: 'new_rising', basePos: 5 },
    { textRu: 'матча зеленый чай порошок', trendSlope: 'rising', basePos: 5 },
  ],
  'cat-edu-toys': [
    { textRu: 'магнитный конструктор для детей', trendSlope: 'rising_fast', basePos: 6 },
    { textRu: 'бизиборд деревянный', trendSlope: 'rising', basePos: 4 },
    { textRu: 'набор для опытов детский', trendSlope: 'new_rising', basePos: 7 },
    { textRu: 'игрушки антистресс сквиш', trendSlope: 'steady', basePos: 3 },
  ],
  'cat-candles': [
    { textRu: 'ароматическая свеча из соевого воска', trendSlope: 'rising_fast', basePos: 6 },
    { textRu: 'диффузор для дома с палочками', trendSlope: 'rising', basePos: 4 },
    { textRu: 'свеча с деревянным фитилем', trendSlope: 'new_rising', basePos: 5 },
  ],
  'cat-kitchen': [
    { textRu: 'набор банок для сыпучих продуктов', trendSlope: 'rising', basePos: 5 },
    { textRu: 'силиконовый коврик для выпечки', trendSlope: 'steady', basePos: 3 },
    { textRu: 'разделочная доска из бамбука', trendSlope: 'rising', basePos: 4 },
  ],
  'cat-pets': [
    { textRu: 'когтеточка домик для кошек', trendSlope: 'rising', basePos: 4 },
    { textRu: 'лакомства для собак натуральные', trendSlope: 'rising_fast', basePos: 6 },
    { textRu: 'наполнитель для кошачьего туалета тофу', trendSlope: 'new_rising', basePos: 5 },
  ],
  'cat-auto': [
    { textRu: 'автошампунь для бесконтактной мойки', trendSlope: 'rising', basePos: 4 },
    { textRu: 'органайзер в багажник автомобиля', trendSlope: 'rising_fast', basePos: 5 },
    { textRu: 'видеорегистратор автомобильный с камерой', trendSlope: 'steady', basePos: 2 }, // triggers exclude keyword filter!
  ],
  'cat-sports': [
    { textRu: 'коврик для йоги нескользящий', trendSlope: 'rising', basePos: 4 },
    { textRu: 'резинки для фитнеса тканевые', trendSlope: 'rising_fast', basePos: 6 },
    { textRu: 'фитнес браслет шагомер', trendSlope: 'steady', basePos: 2 }, // triggers exclude keyword filter!
  ],
  'cat-garden': [
    { textRu: 'семена микрозелени набор', trendSlope: 'rising_fast', basePos: 5 },
    { textRu: 'удобрение для комнатных растений', trendSlope: 'rising', basePos: 4 },
  ],
  'cat-books': [
    { textRu: 'ежедневник недатированный а5', trendSlope: 'rising', basePos: 4 },
    { textRu: 'маркеры для скетчинга набор', trendSlope: 'steady', basePos: 3 },
  ],
  'cat-hobbies': [
    { textRu: 'набор для вышивания крестиком', trendSlope: 'steady', basePos: 3 },
    { textRu: 'эпоксидная смола для творчества', trendSlope: 'rising_fast', basePos: 6 },
  ],
  'cat-tools': [
    { textRu: 'набор отверток для точных работ', trendSlope: 'rising', basePos: 4 },
    { textRu: 'термоклей пистолет со стержнями', trendSlope: 'steady', basePos: 3 },
  ],
  'cat-food': [
    { textRu: 'орехи кешью жареные без соли', trendSlope: 'rising', basePos: 4 },
    { textRu: 'урбеч из семян льна', trendSlope: 'new_rising', basePos: 5 },
  ],
};

const MOCK_PRODUCTS_BY_CATEGORY = {
  'cat-face-care': [
    { id: '100101', titleRu: 'Крем для лица увлажняющий с церамидами и гиалуроновой кислотой 50 мл', price: 690, rating: 4.9, reviews: 420, growth: 28, seller: 'AltaiBioCare', posStart: 7, posEnd: 2 },
    { id: '100102', titleRu: 'Сыворотка для лица с ниацинамидом 10% и цинком 30 мл', price: 540, rating: 4.8, reviews: 185, growth: 22, seller: 'PureLabRU', posStart: 9, posEnd: 3 },
    { id: '100103', titleRu: 'Солнцезащитный крем для лица SPF 50+ легкая текстура', price: 790, rating: 4.9, reviews: 95, growth: 19, seller: 'DermaBotanica', posStart: 12, posEnd: 4 },
    { id: '100104', titleRu: 'Ночной восстанавливающий крем для сухой кожи', price: 850, rating: 4.7, reviews: 1650, growth: 8, seller: 'NaturaClassic', posStart: 1, posEnd: 5 },
  ],
  'cat-herbal-tea': [
    { id: '100201', titleRu: 'Травяной чай Алтайский сбор Иммунитет и тонус 150 г', price: 360, rating: 4.9, reviews: 112, growth: 24, seller: 'SiberiaHerbs', posStart: 8, posEnd: 1 },
    { id: '100202', titleRu: 'Иван-чай ферментированный листовой с чабрецом 200 г', price: 420, rating: 4.8, reviews: 210, growth: 18, seller: 'TaigaLeaf', posStart: 6, posEnd: 2 },
    { id: '100203', titleRu: 'Чайный сбор Спокойный сон с ромашкой и мелиссой 100 г', price: 290, rating: 4.9, reviews: 64, growth: 17, seller: 'MeadowTea', posStart: 11, posEnd: 3 },
  ],
  'cat-edu-toys': [
    { id: '100301', titleRu: 'Магнитный конструктор 64 детали с подсветкой для детей', price: 1490, rating: 4.9, reviews: 310, growth: 35, seller: 'KiddoPlay', posStart: 6, posEnd: 1 },
    { id: '100302', titleRu: 'Деревянный бизиборд Монтессори развивающий дом', price: 2190, rating: 4.8, reviews: 140, growth: 21, seller: 'WoodCraftKids', posStart: 9, posEnd: 3 },
    { id: '100303', titleRu: 'Набор для научных опытов Юный химик 25 экспериментов', price: 980, rating: 4.7, reviews: 78, growth: 16, seller: 'SmartGift', posStart: 10, posEnd: 4 },
  ],
  'cat-candles': [
    { id: '100401', titleRu: 'Ароматическая свеча из соевого воска Ваниль и сандал с деревянным фитилем', price: 620, rating: 4.9, reviews: 88, growth: 20, seller: 'WarmHygge', posStart: 9, posEnd: 2 },
    { id: '100402', titleRu: 'Аромадиффузор для дома Морской бриз 100 мл с палочками', price: 540, rating: 4.8, reviews: 132, growth: 15, seller: 'AromaDom', posStart: 7, posEnd: 3 },
  ],
  'cat-pets': [
    { id: '100501', titleRu: 'Наполнитель для кошачьего туалета тофу зеленый чай 6 л', price: 480, rating: 4.9, reviews: 245, growth: 27, seller: 'EcoMur', posStart: 7, posEnd: 1 },
    { id: '100502', titleRu: 'Лакомства для собак сушеное говяжье легкое 250 г', price: 530, rating: 4.9, reviews: 175, growth: 19, seller: 'HappyTail', posStart: 8, posEnd: 2 },
  ],
  'cat-kitchen': [
    { id: '100601', titleRu: 'Набор стеклянных банок для сыпучих продуктов с бамбуковой крышкой 6 шт', price: 1290, rating: 4.8, reviews: 260, growth: 14, seller: 'HomeOrder', posStart: 5, posEnd: 2 },
    { id: '100602', titleRu: 'Разделочная доска из бамбука с желобком 36х24 см', price: 650, rating: 4.7, reviews: 190, growth: 10, seller: 'KitchenWood', posStart: 6, posEnd: 4 },
  ],
  'cat-auto': [
    { id: '100701', titleRu: 'Складной органайзер в багажник автомобиля из экокожи', price: 1150, rating: 4.8, reviews: 118, growth: 16, seller: 'AutoComfort', posStart: 8, posEnd: 2 },
    { id: '100702', titleRu: 'Видеорегистратор автомобильный HD с ночной съемкой', price: 3200, rating: 4.6, reviews: 410, growth: 12, seller: 'TechAuto', posStart: 4, posEnd: 3 }, // Should be excluded by keyword filter!
  ],
  'cat-sports': [
    { id: '100801', titleRu: 'Коврик для йоги и фитнеса TPE нескользящий 6 мм с чехлом', price: 1190, rating: 4.9, reviews: 165, growth: 21, seller: 'FlexFit', posStart: 7, posEnd: 2 },
    { id: '100802', titleRu: 'Фитнес браслет с измерением пульса и шагомером', price: 1590, rating: 4.5, reviews: 880, growth: 9, seller: 'GadgetSport', posStart: 3, posEnd: 3 }, // Should be excluded by keyword filter!
  ],
  'cat-hobbies': [
    { id: '100901', titleRu: 'Эпоксидная смола ювелирная прозрачная набор для творчества 1 кг', price: 1120, rating: 4.9, reviews: 92, growth: 18, seller: 'ArtResinRU', posStart: 8, posEnd: 2 },
  ],
  'cat-garden': [
    { id: '101001', titleRu: 'Набор для выращивания микрозелени на подоконнике 10 культур', price: 470, rating: 4.8, reviews: 74, growth: 16, seller: 'GreenSprout', posStart: 9, posEnd: 2 },
  ],
  'cat-food': [
    { id: '101101', titleRu: 'Урбеч натуральный из семян белого льна без сахара 250 г', price: 380, rating: 4.9, reviews: 68, growth: 15, seller: 'DagestanBio', posStart: 10, posEnd: 3 },
  ],
  'cat-books': [
    { id: '101201', titleRu: 'Ежедневник недатированный А5 твердая обложка экокожа', price: 490, rating: 4.8, reviews: 154, growth: 11, seller: 'PaperNote', posStart: 6, posEnd: 3 },
  ],
  'cat-tools': [
    { id: '101301', titleRu: 'Набор прецизионных отверток 48 в 1 магнитные биты', price: 740, rating: 4.8, reviews: 210, growth: 13, seller: 'MasterFix', posStart: 6, posEnd: 2 },
  ],
};

function formatDateOffset(baseDate, offsetDays) {
  const d = new Date(baseDate);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function getMockCategoryTree() {
  return MOCK_CATEGORIES.map((c) => ({
    ...c,
    source: DATA_SOURCES.MOCK,
    isMock: true,
  }));
}

/**
 * Generates multi-day mock queries for a category (or tracked niche keyword).
 * Every returned record is tagged `isMock: true`.
 */
export function getMockAutocompleteForTarget({ categoryId, seedKeyword, days = 7, endDate = new Date() }) {
  const baseList = MOCK_QUERIES_BY_CATEGORY[categoryId] || [
    { textRu: seedKeyword, trendSlope: 'rising_fast', basePos: 5 },
    { textRu: `${seedKeyword} отзывы`, trendSlope: 'rising', basePos: 6 },
    { textRu: `${seedKeyword} набор`, trendSlope: 'new_rising', basePos: 7 },
  ];

  const results = [];
  for (const item of baseList) {
    const appearances = [];
    const startOffset = item.trendSlope === 'new_rising' ? -2 : -(days - 1);

    for (let offset = startOffset; offset <= 0; offset++) {
      const date = formatDateOffset(endDate, offset);
      const progress = (offset - startOffset) / Math.max(1, -startOffset);
      let pos = item.basePos;
      if (item.trendSlope === 'rising_fast' || item.trendSlope === 'new_rising') {
        pos = Math.max(1, Math.round(item.basePos - progress * 4));
      } else if (item.trendSlope === 'rising') {
        pos = Math.max(1, Math.round(item.basePos - progress * 2));
      }
      appearances.push({
        date,
        position: pos,
        popularityHint: null,
        source: DATA_SOURCES.MOCK,
        isMock: true,
      });
    }

    results.push({
      textRu: item.textRu,
      categoryId: categoryId || 'cat-custom-niche',
      seedKeyword: seedKeyword || item.textRu,
      source: DATA_SOURCES.MOCK,
      isMock: true,
      dailyAppearances: appearances,
    });
  }

  return results;
}

/**
 * Generates multi-day mock product snapshots for a category (or niche).
 * Every returned record is tagged `isMock: true`.
 */
export function getMockProductsForTarget({ categoryId, nicheKeyword, days = 7, endDate = new Date() }) {
  let rawProducts = MOCK_PRODUCTS_BY_CATEGORY[categoryId];
  if (!rawProducts && nicheKeyword) {
    // Match by keyword across mock catalog
    const needle = nicheKeyword.toLowerCase();
    rawProducts = Object.entries(MOCK_PRODUCTS_BY_CATEGORY)
      .flatMap(([catId, list]) => list.map((p) => ({ ...p, matchedCategoryId: catId })))
      .filter((p) => p.titleRu.toLowerCase().includes(needle.split(' ')[0]));
  }
  if (!rawProducts || rawProducts.length === 0) return [];

  return rawProducts.map((p) => {
    const snapshots = [];
    for (let offset = -(days - 1); offset <= 0; offset++) {
      const date = formatDateOffset(endDate, offset);
      const stepIndex = offset + (days - 1);
      const progress = days > 1 ? stepIndex / (days - 1) : 1;
      const position = Math.max(1, Math.round(p.posStart + (p.posEnd - p.posStart) * progress));
      const reviewsCount = Math.max(0, Math.round(p.reviews - p.growth * (1 - progress)));
      snapshots.push({
        date,
        position,
        price: p.price,
        rating: p.rating,
        reviewsCount,
        source: DATA_SOURCES.MOCK,
        isMock: true,
      });
    }

    return {
      ozonProductId: p.id,
      titleRu: p.titleRu,
      categoryId: p.matchedCategoryId || categoryId,
      url: `https://www.ozon.ru/product/mock-${p.id}/`,
      imageUrl: `https://placehold.co/240x240/1e293b/e2e8f0?text=MOCK+${p.id}`,
      sellerName: p.seller,
      source: DATA_SOURCES.MOCK,
      isMock: true,
      dailySnapshots: snapshots,
    };
  });
}
