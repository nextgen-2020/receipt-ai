import { z } from 'zod';

/** Fixed category list. The LLM must pick one of these, never invent new ones. */
export const CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Shopping',
  'Bills & Utilities',
  'Rent',
  'Subscriptions',
  'Health',
  'Entertainment',
  'Travel',
  'Education',
  'Other',
] as const;
export const CategorySchema = z.enum(CATEGORIES);
export type Category = z.infer<typeof CategorySchema>;

/** Where an expense came from. Matches the "ways to add an expense" in the roadmap. */
export const EXPENSE_SOURCES = [
  'manual',
  'receipt',
  'text',
  'voice',
  'sms',
  'upi_qr',
  'share',
  'recurring',
] as const;
export const ExpenseSourceSchema = z.enum(EXPENSE_SOURCES);
export type ExpenseSource = z.infer<typeof ExpenseSourceSchema>;

/** ISO 4217 code, e.g. INR, AED. */
export const CurrencySchema = z
  .string()
  .length(3)
  .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO code');

/**
 * What the LLM must return from POST /expenses/parse.
 * The app shows it on a confirm screen before saving. It is never saved silently.
 */
export const ParsedExpenseSchema = z.object({
  amount: z.number().positive(),
  currency: CurrencySchema,
  merchant: z.string().min(1).nullable(),
  /** YYYY-MM-DD; null if the input had no date (the app then defaults to today). */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  category: CategorySchema,
  /** 0–1: how sure the model is. Low values are highlighted on the confirm screen. */
  confidence: z.number().min(0).max(1),
});
export type ParsedExpense = z.infer<typeof ParsedExpenseSchema>;

export const ParseExpenseRequestSchema = z
  .object({
    source: ExpenseSourceSchema.extract(['receipt', 'text', 'voice', 'sms', 'share']),
    text: z.string().min(1).max(2000).optional(),
    /** Base64-encoded JPEG/PNG for receipt and screenshot input. */
    imageBase64: z.string().min(1).optional(),
  })
  .refine((r) => r.text !== undefined || r.imageBase64 !== undefined, {
    message: 'Provide text or imageBase64',
  });
export type ParseExpenseRequest = z.infer<typeof ParseExpenseRequestSchema>;
