import { describe, expect, it } from 'vitest';
import { getCategoryDefinition } from '../categories';
import { suggestCategory } from './rules';

const expense = (description: string, merchant?: string) =>
  suggestCategory({ type: 'expense', description, merchant });

describe('suggestCategory', () => {
  it.each([
    ['Weekly shop', 'Tesco', 'food_groceries'],
    ['Lunch', 'Pret', 'restaurants_takeaways'],
    ['Dinner delivered', 'Uber Eats', 'restaurants_takeaways'],
    ['Ride home', 'Uber', 'transport'],
    ['Oyster top-up', undefined, 'transport'],
    ['Netflix', undefined, 'subscriptions'],
    ['Council tax', undefined, 'bills_utilities'],
    ['December rent', undefined, 'rent_housing'],
    ['Flight to Rome', 'easyJet', 'travel'],
  ])('suggests %s at %s as %s', (description, merchant, categoryId) => {
    expect(expense(description, merchant)).toBe(categoryId);
  });

  it('matches whole words only', () => {
    expect(expense('Present for a parent')).toBeUndefined();
    expect(expense('Business cards')).toBeUndefined();
  });

  it('checks the merchant before the description', () => {
    expect(expense('Coffee and groceries', 'Tesco')).toBe('food_groceries');
  });

  it('only suggests categories of the right type', () => {
    expect(suggestCategory({ type: 'income', description: 'Salary' })).toBe('salary');
    expect(suggestCategory({ type: 'income', description: 'Tesco' })).toBeUndefined();
    expect(suggestCategory({ type: 'expense', description: 'Salary' })).toBeUndefined();
  });

  it('returns undefined when nothing matches', () => {
    expect(expense('Something unusual')).toBeUndefined();
  });

  it('only ever suggests real categories of the right type', () => {
    for (const [type, description] of [
      ['expense', 'tesco pret uber netflix rent gym cinema hotel course amazon'],
      ['income', 'salary invoice gift refund etsy'],
    ] as const) {
      const id = suggestCategory({ type, description });
      expect(getCategoryDefinition(id ?? '')?.type).toBe(type);
    }
  });
});
