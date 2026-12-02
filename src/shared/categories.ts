import type { CategoryColor, CategoryType } from '../models/category';

/**
 * The default categories as plain data: no icons or React, so the finance
 * engine (and, later, the server) can use them. Icons are added in
 * `constants/categories.ts`.
 *
 * IDs are stable storage keys: never change or reuse one, or existing
 * transactions would point at the wrong category.
 */
export const CATEGORY_DEFINITIONS = [
  // Expenses
  { id: 'food_groceries', label: 'Food & Groceries', type: 'expense', color: 'chart-1' },
  {
    id: 'restaurants_takeaways',
    label: 'Restaurants & Takeaways',
    type: 'expense',
    color: 'chart-2',
  },
  { id: 'transport', label: 'Transport', type: 'expense', color: 'chart-3' },
  { id: 'shopping', label: 'Shopping', type: 'expense', color: 'chart-4' },
  { id: 'bills_utilities', label: 'Bills & Utilities', type: 'expense', color: 'chart-5' },
  { id: 'rent_housing', label: 'Rent & Housing', type: 'expense', color: 'chart-6' },
  { id: 'entertainment', label: 'Entertainment', type: 'expense', color: 'chart-7' },
  { id: 'subscriptions', label: 'Subscriptions', type: 'expense', color: 'chart-8' },
  { id: 'health_fitness', label: 'Health & Fitness', type: 'expense', color: 'chart-9' },
  { id: 'travel', label: 'Travel', type: 'expense', color: 'chart-10' },
  { id: 'education', label: 'Education', type: 'expense', color: 'chart-11' },
  { id: 'other_expense', label: 'Other', type: 'expense', color: 'chart-12' },
  // Income
  { id: 'salary', label: 'Salary', type: 'income', color: 'chart-1' },
  { id: 'freelance', label: 'Freelance', type: 'income', color: 'chart-3' },
  { id: 'side_income', label: 'Side Income', type: 'income', color: 'chart-5' },
  { id: 'gifts', label: 'Gifts', type: 'income', color: 'chart-7' },
  { id: 'refunds', label: 'Refunds', type: 'income', color: 'chart-9' },
  { id: 'other_income', label: 'Other Income', type: 'income', color: 'chart-12' },
  // Money moved between your own accounts: neither income nor spending.
  { id: 'transfer', label: 'Transfer', type: 'transfer', color: 'chart-12' },
] as const satisfies readonly CategoryDefinition[];

export interface CategoryDefinition {
  id: string;
  label: string;
  type: CategoryType;
  color: CategoryColor;
}

export type DefaultCategoryId = (typeof CATEGORY_DEFINITIONS)[number]['id'];

/** Every transfer uses this category. */
export const TRANSFER_CATEGORY_ID = 'transfer';

const DEFINITION_BY_ID = new Map<string, CategoryDefinition>(
  CATEGORY_DEFINITIONS.map((c) => [c.id, c]),
);

export function getCategoryDefinition(id: string): CategoryDefinition | undefined {
  return DEFINITION_BY_ID.get(id);
}

/** Each category's position in the default list, for a stable display order. */
export const CATEGORY_ORDER: ReadonlyMap<string, number> = new Map(
  CATEGORY_DEFINITIONS.map((c, i) => [c.id, i]),
);
