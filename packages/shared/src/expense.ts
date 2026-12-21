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

/**  e.g. INR, AED. */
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

/** Money: positive, at most 2 decimal places, fits the DECIMAL(12,2) column. */
export const AmountSchema = z
  .number('Amount must be a number')
  .positive('Amount must be more than 0')
  .multipleOf(0.01, 'Amount can have at most 2 decimal places')
  .max(9_999_999_999.99, 'Amount is too large');

/** A real calendar day as YYYY-MM-DD (2026-02-30 is rejected). */
export const DateOnlySchema = z.iso.date('Date must be YYYY-MM-DD');

/** POST /expenses: what the app sends after the confirm screen (or the manual form). */
export const CreateExpenseSchema = z.object({
  amount: AmountSchema,
  currency: CurrencySchema,
  merchant: z.string().trim().min(1).max(200).nullable().default(null),
  date: DateOnlySchema,
  category: CategorySchema,
  source: ExpenseSourceSchema.default('manual'),
  note: z.string().trim().max(500).nullable().default(null),
});
export type CreateExpense = z.input<typeof CreateExpenseSchema>;

/** PATCH /expenses/:id: change any of these; where it came from (`source`) stays fixed. */
export const UpdateExpenseSchema = z
  .object({
    amount: AmountSchema,
    currency: CurrencySchema,
    merchant: z.string().trim().min(1).max(200).nullable(),
    date: DateOnlySchema,
    category: CategorySchema,
    note: z.string().trim().max(500).nullable(),
  })
  .partial()
  .refine((u) => Object.keys(u).length > 0, { message: 'Nothing to update' });
export type UpdateExpense = z.infer<typeof UpdateExpenseSchema>;

/** An expense as the API returns it. */
export const ExpenseSchema = z.object({
  id: z.uuid(),
  amount: z.number(),
  currency: z.string(),
  merchant: z.string().nullable(),
  date: DateOnlySchema,
  category: CategorySchema,
  source: ExpenseSourceSchema,
  note: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Expense = z.infer<typeof ExpenseSchema>;

/** GET /expenses query: newest first, optional filters, page by page. */
export const ListExpensesQuerySchema = z
  .object({
    from: DateOnlySchema.optional(),
    to: DateOnlySchema.optional(),
    category: CategorySchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    /** `nextCursor` from the previous page. */
    cursor: z.uuid('Invalid cursor').optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: '`from` must be before `to`' });
export type ListExpensesQuery = z.input<typeof ListExpensesQuerySchema>;

export const ExpenseListSchema = z.object({
  items: z.array(ExpenseSchema),
  /** Pass as `cursor` to get the next page; null when there are no more. */
  nextCursor: z.uuid().nullable(),
});
export type ExpenseList = z.infer<typeof ExpenseListSchema>;
