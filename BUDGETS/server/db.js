import pg from 'pg'

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Put your Neon connection string in server/.env (see .env.example).');
  process.exit(1);
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30_000,
});

// Neon suspends idle databases and closes their connections; without this
// handler a closed idle connection would crash the whole server
pool.on('error', (err) => console.error('Idle database connection closed:', err.message));

// ---------- schema (safe to run on every start) ----------
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS budgets (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    currency   TEXT NOT NULL,
    balance    NUMERIC(14, 2) NOT NULL DEFAULT 0,
    position   INTEGER NOT NULL            -- keeps the order of the cards
  );

  CREATE TABLE IF NOT EXISTS operations (
    id         TEXT PRIMARY KEY,
    budget_id  TEXT NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
    value      NUMERIC(14, 2) NOT NULL,    -- positive = debit, negative = credit
    note       TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL
  );

  CREATE INDEX IF NOT EXISTS operations_budget_id_idx ON operations (budget_id, created_at DESC);
`;

export async function createSchema() {
  await pool.query(SCHEMA);
}

// ---------- read: rows -> the same shape the React app uses ----------
export async function loadBudgets() {
  const [budgets, operations] = await Promise.all([
    pool.query('SELECT id, name, currency, balance FROM budgets ORDER BY position'),
    pool.query('SELECT id, budget_id, value, note, created_at FROM operations ORDER BY created_at DESC, id'),
  ]);

  const byId = new Map(
    budgets.rows.map((b) => [b.id, {
      id: b.id,
      name: b.name,
      currency: b.currency,
      balance: Number(b.balance),              // NUMERIC arrives as a string
      history: [],
    }]),
  );
  for (const op of operations.rows) {
    byId.get(op.budget_id)?.history.push({
      id: op.id,
      value: Number(op.value),
      note: op.note,
      date: op.created_at.toISOString(),
    });
  }
  return [...byId.values()];
}

// ---------- write: replace everything in one transaction ----------
// The app sends the whole list on every change. Replacing it inside a
// transaction means a failed save leaves the previous data untouched.
export async function saveBudgets(budgets) {
  const ops = budgets.flatMap((b) => b.history.map((op) => ({ ...op, budgetId: b.id })));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM budgets');   // operations go too (ON DELETE CASCADE)
    if (budgets.length) {
      await client.query(
        `INSERT INTO budgets (id, name, currency, balance, position)
         SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::numeric[], $5::int[])`,
        [
          budgets.map((b) => b.id),
          budgets.map((b) => b.name),
          budgets.map((b) => b.currency),
          budgets.map((b) => b.balance),
          budgets.map((_, i) => i),
        ],
      );
    }
    if (ops.length) {
      await client.query(
        `INSERT INTO operations (id, budget_id, value, note, created_at)
         SELECT * FROM unnest($1::text[], $2::text[], $3::numeric[], $4::text[], $5::timestamptz[])`,
        [
          ops.map((o) => o.id),
          ops.map((o) => o.budgetId),
          ops.map((o) => o.value),
          ops.map((o) => o.note ?? ''),
          ops.map((o) => o.date),
        ],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ---------- check incoming data before it reaches the database ----------
const isText = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isDate = (v) => isText(v) && !Number.isNaN(Date.parse(v));

export function isValidBudgetList(list) {
  return Array.isArray(list) && list.every((b) =>
    b && isText(b.id) && isText(b.name) && isText(b.currency) && isNum(b.balance) &&
    Array.isArray(b.history) && b.history.every((op) =>
      op && isText(op.id) && isNum(op.value) && isText(op.note ?? '') && isDate(op.date)),
  );
}
