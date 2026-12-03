import { fromCents, toCents } from '../../common/money/cents.js';

export type ExpenseAmount = { amount: number | { toString(): string }; includedInProfit: boolean; category?: string };
/** Shared by trip totals, filtered stats and accounting category totals. */
export function expenseTotals(rows: ExpenseAmount[]) {
  let included = 0, excluded = 0;
  for (const row of rows) {
    if (row.includedInProfit) included += toCents(row.amount);
    else excluded += toCents(row.amount);
  }
  return { count: rows.length, included: fromCents(included), excluded: fromCents(excluded), total: fromCents(included + excluded) };
}
const CATEGORY_LABELS: Record<string, string> = { CATERING: 'Catering', TRANSPORTATION: 'Transportation', OTHER: 'Other' };
/** How a person reads a category, on exports and PDFs; the enum stays on the wire. */
export const expenseCategoryLabel = (category: string) => CATEGORY_LABELS[category] ?? category;
export function expensesByCategory(rows: ExpenseAmount[]) {
  return ['CATERING', 'TRANSPORTATION', 'OTHER'].map(category => ({
    category, label: expenseCategoryLabel(category), ...expenseTotals(rows.filter(row => row.category === category)),
  }));
}

