import {
  ArrowLeftRight,
  Banknote,
  Briefcase,
  Bus,
  CircleEllipsis,
  Clapperboard,
  Dumbbell,
  Gift,
  GraduationCap,
  House,
  Laptop,
  Lightbulb,
  Plane,
  Repeat,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Category } from '../models/category';
import type { TransactionType } from '../models/primitives';
import type { DefaultCategoryId } from '../shared/categories';
import { CATEGORY_DEFINITIONS } from '../shared/categories';

const ICONS: Record<DefaultCategoryId, LucideIcon> = {
  food_groceries: ShoppingCart,
  restaurants_takeaways: UtensilsCrossed,
  transport: Bus,
  shopping: ShoppingBag,
  bills_utilities: Lightbulb,
  rent_housing: House,
  entertainment: Clapperboard,
  subscriptions: Repeat,
  health_fitness: Dumbbell,
  travel: Plane,
  education: GraduationCap,
  other_expense: CircleEllipsis,
  salary: Briefcase,
  freelance: Laptop,
  side_income: Sparkles,
  gifts: Gift,
  refunds: RotateCcw,
  other_income: Banknote,
  transfer: ArrowLeftRight,
};

/**
 * Default categories with their icons, for the UI. The data itself lives in
 * `shared/categories.ts`, which the finance engine uses without React.
 */
export const DEFAULT_CATEGORIES: readonly Category[] = CATEGORY_DEFINITIONS.map((c) => ({
  ...c,
  icon: ICONS[c.id],
}));

export type { DefaultCategoryId };

const CATEGORY_BY_ID = new Map<string, Category>(DEFAULT_CATEGORIES.map((c) => [c.id, c]));

export function getCategory(id: string): Category | undefined {
  return CATEGORY_BY_ID.get(id);
}

export function getCategoriesByType(type: TransactionType): Category[] {
  return DEFAULT_CATEGORIES.filter((category) => category.type === type);
}

/** True if the category exists and belongs to the given transaction type. */
export function isCategoryForType(id: string, type: TransactionType): boolean {
  return getCategory(id)?.type === type;
}
