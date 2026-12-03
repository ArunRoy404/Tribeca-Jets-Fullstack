import { describe, expect, it } from 'vitest';
import { priceQuote, readLineItems, suggestBasePrice } from './quotes.pricing.js';

const base = {
  basePrice: 79500,
  fetEnabled: true,
  fetRate: 0.075,
  operatorCost: 65000,
  lineItems: [],
};

describe('priceQuote', () => {
  it('adds FET to the base charter price', () => {
    const priced = priceQuote(base);
    expect(priced.fetAmount).toBe(5962.5);
    expect(priced.totalPrice).toBe(85462.5);
  });

  it('charges no FET when the leg is exempt', () => {
    const priced = priceQuote({ ...base, fetEnabled: false });
    expect(priced.fetAmount).toBe(0);
    expect(priced.totalPrice).toBe(79500);
  });

  /**
   * The rule that keeps the tax honest: FET is charged on taxable air
   * transportation, which is the charter — not on the catering.
   */
  it('does not charge FET on the extras', () => {
    const priced = priceQuote({
      ...base,
      lineItems: [{ label: 'Ground transport', amount: 850, included: false }],
    });
    expect(priced.fetAmount).toBe(5962.5);
    expect(priced.extrasTotal).toBe(850);
    expect(priced.totalPrice).toBe(86312.5);
  });

  it('counts an included line as words, not money', () => {
    const priced = priceQuote({
      ...base,
      lineItems: [{ label: 'Catering', amount: null, included: true }],
    });
    expect(priced.extrasTotal).toBe(0);
    expect(priced.lineItems).toHaveLength(1);
  });

  /**
   * The one that matters most. A margin nobody has priced must read as
   * unknown, never as every penny being profit.
   */
  it('reports an unpriced margin as null, not as 100%', () => {
    const priced = priceQuote({ ...base, operatorCost: null });
    expect(priced.grossProfit).toBeNull();
    expect(priced.marginPercentage).toBeNull();
  });

  it('works out gross profit and margin excluding pass-through FET', () => {
    const priced = priceQuote(base);
    expect(priced.grossProfit).toBe(14500);
    expect(priced.marginPercentage).toBe(18.2);

    // QA Report #4 audit benchmark: $11,400 charter, $9,500 cost, 7.5% FET
    const audited = priceQuote({
      basePrice: 11400,
      fetEnabled: true,
      fetRate: 0.075,
      operatorCost: 9500,
      lineItems: [],
    });
    expect(audited.fetAmount).toBe(855);
    expect(audited.totalPrice).toBe(12255);
    expect(audited.grossProfit).toBe(1900);
    expect(audited.marginPercentage).toBe(16.7);
  });

  it('holds cents exactly rather than drifting in binary floating point', () => {
    const priced = priceQuote({
      ...base,
      basePrice: 0.1,
      fetEnabled: false,
      operatorCost: null,
      lineItems: [
        { label: 'a', amount: 0.2, included: false },
        { label: 'b', amount: 0.1, included: false },
      ],
    });
    expect(priced.extrasTotal).toBe(0.3);
    expect(priced.totalPrice).toBe(0.4);
  });

  it('treats a zero total as having no margin rather than dividing by zero', () => {
    const priced = priceQuote({
      ...base,
      basePrice: 0,
      fetEnabled: false,
      operatorCost: 0,
    });
    expect(priced.totalPrice).toBe(0);
    expect(priced.marginPercentage).toBeNull();
  });
});

describe('readLineItems', () => {
  it('drops anything that is not a usable line', () => {
    expect(
      readLineItems([
        { label: 'Real', amount: 100, included: false },
        { amount: 50 },
        null,
        'nonsense',
        { label: 'Words', amount: 'lots', included: true },
      ]),
    ).toEqual([
      { label: 'Real', amount: 100, included: false },
      { label: 'Words', amount: null, included: true },
    ]);
  });

  it('survives a column that is not an array at all', () => {
    expect(readLineItems(null)).toEqual([]);
    expect(readLineItems({ label: 'x' })).toEqual([]);
  });
});

describe('suggestBasePrice', () => {
  it('puts the markup on top of the operator cost', () => {
    expect(suggestBasePrice(65000, 0.15)).toBe(74750);
    expect(suggestBasePrice(65000, 0.2)).toBe(78000);
  });

  it('suggests the cost itself at a zero markup', () => {
    expect(suggestBasePrice(42100, 0)).toBe(42100);
  });

  it('rounds to the cent rather than carrying float noise', () => {
    // 1234.56 * 1.1 is 1358.0160000000001 in floating point.
    expect(suggestBasePrice(1234.56, 0.1)).toBe(1358.02);
  });

  it('feeds priceQuote like a typed price, so FET lands on the suggestion', () => {
    const priced = priceQuote({ ...base, basePrice: suggestBasePrice(65000, 0.15) });
    expect(priced.basePrice).toBe(74750);
    expect(priced.fetAmount).toBe(5606.25);
    expect(priced.totalPrice).toBe(80356.25);
  });
});

describe('B11 applied credit pricing (inputs in cents)', () => {
  const charter = { ...base, basePrice: 20000, operatorCost: 16000 };
  it("pins Ari's 20,000 less 5,000 example without reducing profit", () => {
    expect(priceQuote(charter, { beforeFet: 500000, afterFet: 0 })).toMatchObject({ taxableBase: 15000, fetAmount: 1125, totalPrice: 21125, creditApplied: 5000, amountDue: 16125, grossProfit: 4000 });
  });
  it('after-FET credit leaves the tax unchanged', () => {
    expect(priceQuote(charter, { beforeFet: 0, afterFet: 500000 })).toMatchObject({ taxableBase: 20000, fetAmount: 1500, amountDue: 16500 });
  });
  it.each([charter, { ...charter, fetEnabled: false }, { ...charter, lineItems: [{ label: 'Catering', amount: 250.25 }] }])('zero credit preserves all existing figures', (row) => {
    expect(priceQuote(row, { beforeFet: 0, afterFet: 0 })).toEqual(priceQuote(row));
  });
  it('rounds half cents up after subtracting credit', () => {
    expect(priceQuote({ ...charter, basePrice: 1.41 }, { beforeFet: 1, afterFet: 0 })).toMatchObject({ taxableBase: 1.4, fetAmount: 0.11, amountDue: 1.51 });
  });
});
