/**
 * Offline Russian -> English e-commerce dictionary + word/transliteration fallback.
 * Guarantees deterministic, readable English even if external free translation APIs
 * are offline or rate-limited.
 */

const EXACT_PHRASES = {
  'одежда': 'Clothes',
  'электроника': 'Electronics',
  'обувь': 'Shoes',
  'аксессуары и сумки': 'Accessories & Bags',
  'ювелирные изделия': 'Jewelry',
  'бытовая техника': 'Home Appliances',
  'аксессуары для телефонов': 'Phone Accessories',
  'красота и уход': 'Beauty & Care',
  'уход за лицом': 'Face Care',
  'уход за волосами': 'Hair Care',
  'здоровье и травы': 'Health & Herbal',
  'травяные чаи и сборы': 'Herbal Teas & Blends',
  'игрушки и дети': 'Toys & Kids',
  'развивающие игрушки': 'Educational Toys',
  'дом и декор': 'Home & Decor',
  'свечи и ароматы для дома': 'Candles & Home Fragrance',
  'кухня и посуда': 'Kitchen & Cookware',
  'продукты питания': 'Food & Grocery',
  'товары для животных': 'Pet Supplies',
  'автотовары': 'Auto Accessories',
  'спорт и отдых': 'Sports & Outdoor',
  'сад и огород': 'Garden & Patio',
  'книги и канцелярия': 'Books & Stationery',
  'хобби и творчество': 'Hobbies & Crafts',
  'инструменты и ремонт': 'Tools & Repair',
};

const WORD_GLOSSARY = {
  крем: 'cream',
  для: 'for',
  лица: 'face',
  лицо: 'face',
  увлажняющий: 'moisturizing',
  ночной: 'night',
  восстанавливающий: 'repair',
  солнцезащитный: 'sunscreen',
  спф: 'SPF',
  сыворотка: 'serum',
  с: 'with',
  и: 'and',
  церамидами: 'ceramides',
  гиалуроновой: 'hyaluronic',
  кислотой: 'acid',
  ниацинамидом: 'niacinamide',
  цинком: 'zinc',
  патчи: 'patches',
  глаз: 'eyes',
  гидрогелевые: 'hydrogel',
  маска: 'mask',
  волос: 'hair',
  шампунь: 'shampoo',
  без: 'without',
  сульфатов: 'sulfates',
  термозащита: 'heat protectant',
  спрей: 'spray',
  травяной: 'herbal',
  чай: 'tea',
  алтайский: 'Altai',
  сбор: 'blend',
  иван: 'fireweed',
  ферментированный: 'fermented',
  листовой: 'loose leaf',
  чабрецом: 'thyme',
  мятой: 'mint',
  сна: 'sleep',
  ромашкой: 'chamomile',
  мелиссой: 'lemon balm',
  матча: 'matcha',
  зеленый: 'green',
  порошок: 'powder',
  игрушки: 'toys',
  магнитный: 'magnetic',
  конструктор: 'building blocks',
  детей: 'kids',
  детский: 'kids',
  бизиборд: 'busy board',
  деревянный: 'wooden',
  набор: 'set',
  опытов: 'science experiments',
  антистресс: 'stress relief',
  сквиш: 'squishy',
  ароматическая: 'scented',
  свеча: 'candle',
  из: 'of',
  соевого: 'soy',
  воска: 'wax',
  диффузор: 'diffuser',
  аромадиффузор: 'aroma diffuser',
  дома: 'home',
  палочками: 'reed sticks',
  фитилем: 'wick',
  банок: 'jars',
  сыпучих: 'dry',
  продуктов: 'foods',
  силиконовый: 'silicone',
  коврик: 'mat',
  выпечки: 'baking',
  разделочная: 'cutting',
  доска: 'board',
  бамбука: 'bamboo',
  когтеточка: 'cat scratcher',
  домик: 'house',
  кошек: 'cats',
  кошачьего: 'cat',
  туалета: 'litter',
  наполнитель: 'litter',
  тофу: 'tofu',
  лакомства: 'treats',
  собак: 'dogs',
  натуральные: 'natural',
  автошампунь: 'car wash shampoo',
  органайзер: 'organizer',
  багажник: 'trunk',
  автомобиля: 'car',
  видеорегистратор: 'dashcam',
  камерой: 'camera',
  йоги: 'yoga',
  нескользящий: 'non-slip',
  резинки: 'resistance bands',
  фитнеса: 'fitness',
  тканевые: 'fabric',
  фитнес: 'fitness',
  браслет: 'tracker',
  шагомер: 'pedometer',
  семена: 'seeds',
  микрозелени: 'microgreens',
  удобрение: 'fertilizer',
  комнатных: 'indoor',
  растений: 'plants',
  ежедневник: 'planner',
  недатированный: 'undated',
  маркеры: 'markers',
  скетчинга: 'sketching',
  вышивания: 'embroidery',
  крестиком: 'cross-stitch',
  эпоксидная: 'epoxy',
  смола: 'resin',
  творчества: 'crafts',
  отверток: 'screwdriver',
  точных: 'precision',
  работ: 'work',
  термоклей: 'hot glue',
  пистолет: 'gun',
  орехи: 'nuts',
  кешью: 'cashew',
  жареные: 'roasted',
  соли: 'salt',
  урбеч: 'nut butter',
  семян: 'seeds',
  льна: 'flax',
  сухой: 'dry',
  кожи: 'skin',
  легкая: 'lightweight',
  текстура: 'texture',
  мл: 'ml',
  г: 'g',
  л: 'L',
  шт: 'pcs',
  отзывы: 'reviews',
  пантенолом: 'panthenol',
  сибирский: 'Siberian',
  лаванда: 'lavender',
  кедр: 'cedar',
};

export const TRANSLATION_UNAVAILABLE = 'translation unavailable';

export async function translateWithDictionaryFallback(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return '';

  // Non-Cyrillic text does not need RU->EN translation
  if (!/[а-яё]/i.test(trimmed)) return trimmed;

  const exact = EXACT_PHRASES[trimmed.toLowerCase()];
  if (exact) return exact;

  const tokens = trimmed.split(/(\s+|[-,/()+%]+)/);
  let hasUntranslatedCyrillic = false;
  let translatedWordCount = 0;

  const translated = tokens
    .map((tok) => {
      if (!tok || /^[\s\-,/()+%]+$/.test(tok)) return tok;
      const clean = tok.toLowerCase();
      if (WORD_GLOSSARY[clean]) {
        translatedWordCount += 1;
        return WORD_GLOSSARY[clean];
      }
      if (/[а-яё]/i.test(tok)) {
        hasUntranslatedCyrillic = true;
        return tok; // Never fake romanized Russian
      }
      return tok;
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

  // If any Cyrillic word could not be translated accurately, return explicit marker
  // instead of romanizing Russian words.
  if (hasUntranslatedCyrillic || translatedWordCount === 0) {
    return TRANSLATION_UNAVAILABLE;
  }

  return translated.charAt(0).toUpperCase() + translated.slice(1);
}
