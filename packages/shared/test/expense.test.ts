import { describe, expect, it } from 'vitest';
import { ParsedExpenseSchema, ParseExpenseRequestSchema } from '../src';

describe('ParsedExpenseSchema', () => {
  const valid = {
    amount: 450,
    currency: 'INR',
    merchant: 'Starbucks',
    date: '2026-12-09',
    category: 'Food & Dining',
    confidence: 0.92,
  };

  it('accepts a well-formed expense', () => {
    expect(ParsedExpenseSchema.parse(valid)).toEqual(valid);
  });

  it('rejects categories outside the fixed list', () => {
    expect(ParsedExpenseSchema.safeParse({ ...valid, category: 'Coffee' }).success).toBe(false);
  });

  it('rejects non-positive amounts and bad currency codes', () => {
    expect(ParsedExpenseSchema.safeParse({ ...valid, amount: 0 }).success).toBe(false);
    expect(ParsedExpenseSchema.safeParse({ ...valid, currency: 'rs' }).success).toBe(false);
  });

  it('allows a missing date and merchant as null', () => {
    expect(ParsedExpenseSchema.safeParse({ ...valid, date: null, merchant: null }).success).toBe(
      true,
    );
  });
});

describe('ParseExpenseRequestSchema', () => {
  it('requires text or an image', () => {
    expect(ParseExpenseRequestSchema.safeParse({ source: 'text' }).success).toBe(false);
    expect(
      ParseExpenseRequestSchema.safeParse({ source: 'text', text: 'Paid 450 for lunch' }).success,
    ).toBe(true);
  });

  it('rejects sources that are not parsed by the LLM', () => {
    expect(ParseExpenseRequestSchema.safeParse({ source: 'manual', text: 'x' }).success).toBe(
      false,
    );
  });
});
