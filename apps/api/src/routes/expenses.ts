import {
  CreateExpenseSchema,
  ListExpensesQuerySchema,
  UpdateExpenseSchema,
  type Category,
  type Expense,
  type ExpenseList,
  type ExpenseSource,
} from '@receipt-ai/shared';
import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { Prisma, type Expense as ExpenseRow } from '../generated/prisma/client';

/** DB row → API shape. Amounts leave as numbers, dates as YYYY-MM-DD. */
function toExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    amount: row.amount.toNumber(),
    currency: row.currency,
    merchant: row.merchant,
    date: toDateOnly(row.date),
    // Only ever written by this API after validation, so these are known values.
    category: row.category as Category,
    source: row.source as ExpenseSource,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** "2026-12-19" ↔ a Date at midnight UTC, so no timezone can shift the day. */
const fromDateOnly = (d: string) => new Date(`${d}T00:00:00.000Z`);
const toDateOnly = (d: Date) => d.toISOString().slice(0, 10);

/** Sent as a string so the database gets exactly "19.99", not a float approximation. */
const toMoney = (n: number) => n.toFixed(2);

const IdParamsSchema = z.object({ id: z.uuid() });

/**
 * "Not found" for both a missing expense and someone else's expense, so nobody
 * can probe which ids exist.
 */
const notFound = (reply: FastifyReply) =>
  reply.code(404).send({ error: 'not_found', message: 'Expense not found' });

export const expenseRoutes: FastifyPluginAsync = async (app) => {
  // Every route in this file needs a logged-in user.
  app.addHook('onRequest', app.authenticate);

  app.post('/expenses', async (req, reply) => {
    const input = CreateExpenseSchema.parse(req.body);
    const row = await app.db.expense.create({
      data: {
        ...input,
        userId: req.user.sub,
        amount: toMoney(input.amount),
        date: fromDateOnly(input.date),
      },
    });
    return reply.code(201).send(toExpense(row));
  });

  app.get('/expenses', async (req, reply) => {
    const q = ListExpensesQuerySchema.parse(req.query);
    const userId = req.user.sub;

    if (q.cursor) {
      const owned = await app.db.expense.findFirst({
        where: { id: q.cursor, userId },
        select: { id: true },
      });
      if (!owned) {
        return reply.code(400).send({ error: 'invalid_cursor', message: 'Invalid cursor' });
      }
    }

    // Ask for one extra row: if it comes back, there is another page.
    const rows = await app.db.expense.findMany({
      where: {
        userId,
        category: q.category,
        date: {
          gte: q.from ? fromDateOnly(q.from) : undefined,
          lte: q.to ? fromDateOnly(q.to) : undefined,
        },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });

    const page = rows.slice(0, q.limit);
    const body: ExpenseList = {
      items: page.map(toExpense),
      nextCursor: rows.length > q.limit ? (page.at(-1)?.id ?? null) : null,
    };
    return body;
  });

  app.get('/expenses/:id', async (req, reply) => {
    const params = IdParamsSchema.safeParse(req.params);
    if (!params.success) return notFound(reply);

    const row = await app.db.expense.findFirst({
      where: { id: params.data.id, userId: req.user.sub },
    });
    return row ? toExpense(row) : notFound(reply);
  });

  app.patch('/expenses/:id', async (req, reply) => {
    const params = IdParamsSchema.safeParse(req.params);
    if (!params.success) return notFound(reply);
    const input = UpdateExpenseSchema.parse(req.body);

    try {
      // `userId` in the filter means you can only ever update your own expense.
      const row = await app.db.expense.update({
        where: { id: params.data.id, userId: req.user.sub },
        data: {
          ...input,
          amount: input.amount === undefined ? undefined : toMoney(input.amount),
          date: input.date === undefined ? undefined : fromDateOnly(input.date),
        },
      });
      return toExpense(row);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        return notFound(reply);
      }
      throw err;
    }
  });

  app.delete('/expenses/:id', async (req, reply) => {
    const params = IdParamsSchema.safeParse(req.params);
    if (!params.success) return notFound(reply);

    const { count } = await app.db.expense.deleteMany({
      where: { id: params.data.id, userId: req.user.sub },
    });
    return count === 0 ? notFound(reply) : reply.code(204).send();
  });
};
