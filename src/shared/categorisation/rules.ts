import type { DefaultCategoryId } from '../categories';

/**
 * Local categorisation rules: well-known UK merchants and plain keywords.
 * They run anywhere, offline, on any data, so a suggestion never needs to
 * leave the browser. The server asks an AI model only when none match, and
 * only for demo data.
 *
 * Each rule matches whole words in the merchant or description, case
 * insensitively. Order matters: the first matching rule wins, so specific
 * names come before general words ("Uber Eats" before "Uber").
 */
interface Rule {
  categoryId: DefaultCategoryId;
  /** Whole words or phrases, lower case. */
  words: readonly string[];
}

const EXPENSE_RULES: readonly Rule[] = [
  {
    categoryId: 'restaurants_takeaways',
    words: [
      'uber eats',
      'deliveroo',
      'just eat',
      'nandos',
      "nando's",
      'pret',
      'greggs',
      'costa',
      'starbucks',
      'pizza',
      'takeaway',
      'restaurant',
      'cafe',
      'coffee',
    ],
  },
  {
    categoryId: 'food_groceries',
    words: [
      'tesco',
      'sainsburys',
      "sainsbury's",
      'asda',
      'aldi',
      'lidl',
      'morrisons',
      'waitrose',
      'co-op',
      'ocado',
      'groceries',
      'supermarket',
    ],
  },
  {
    categoryId: 'transport',
    words: [
      'tfl',
      'oyster',
      'uber',
      'bolt',
      'trainline',
      'national rail',
      'bus',
      'train',
      'taxi',
      'petrol',
      'fuel',
      'parking',
    ],
  },
  {
    categoryId: 'subscriptions',
    words: [
      'netflix',
      'spotify',
      'disney+',
      'disney plus',
      'apple music',
      'youtube premium',
      'amazon prime',
      'subscription',
    ],
  },
  {
    categoryId: 'bills_utilities',
    words: [
      'british gas',
      'octopus energy',
      'edf',
      'thames water',
      'council tax',
      'broadband',
      'electricity',
      'gas bill',
      'water bill',
      'phone bill',
      'mobile contract',
    ],
  },
  { categoryId: 'rent_housing', words: ['rent', 'mortgage', 'letting agent', 'landlord'] },
  {
    categoryId: 'health_fitness',
    words: ['puregym', 'the gym group', 'gym', 'boots', 'pharmacy', 'dentist', 'prescription'],
  },
  {
    categoryId: 'entertainment',
    words: ['cinema', 'odeon', 'vue', 'theatre', 'concert', 'tickets', 'steam'],
  },
  {
    categoryId: 'travel',
    words: ['easyjet', 'ryanair', 'british airways', 'airbnb', 'hotel', 'flight'],
  },
  { categoryId: 'education', words: ['udemy', 'coursera', 'tuition', 'course', 'textbook'] },
  {
    categoryId: 'shopping',
    words: ['amazon', 'argos', 'ikea', 'john lewis', 'primark', 'uniqlo', 'zara', 'h&m', 'currys'],
  },
];

const INCOME_RULES: readonly Rule[] = [
  { categoryId: 'salary', words: ['salary', 'payroll', 'wages', 'paye'] },
  {
    categoryId: 'freelance',
    words: ['freelance', 'invoice', 'client payment', 'upwork', 'fiverr'],
  },
  { categoryId: 'gifts', words: ['gift', 'birthday money'] },
  { categoryId: 'refunds', words: ['refund', 'cashback', 'tax rebate'] },
  { categoryId: 'side_income', words: ['vinted', 'ebay sale', 'etsy', 'side hustle'] },
];

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Whole-word matching: "rent" must not match "parent", nor "bus" "business".
const compiled = (rules: readonly Rule[]) =>
  rules.map(({ categoryId, words }) => ({
    categoryId,
    pattern: new RegExp(`(^|[^a-z0-9])(${words.map(escape).join('|')})(?![a-z0-9])`, 'i'),
  }));

const RULES = { expense: compiled(EXPENSE_RULES), income: compiled(INCOME_RULES) };

/**
 * The category a local rule suggests for a transaction, or undefined when
 * none matches. The merchant is checked before the description.
 */
export function suggestCategory({
  type,
  description,
  merchant,
}: {
  type: 'expense' | 'income';
  description: string;
  merchant?: string | undefined;
}): DefaultCategoryId | undefined {
  for (const text of [merchant, description]) {
    if (!text) continue;
    const match = RULES[type].find(({ pattern }) => pattern.test(text));
    if (match) return match.categoryId;
  }
  return undefined;
}
