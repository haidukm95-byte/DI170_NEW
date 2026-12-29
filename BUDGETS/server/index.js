import express from 'express'
import cors from 'cors'
import { readFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { pool, createSchema, loadBudgets, saveBudgets, isValidBudgetList } from './db.js'

const here = path.dirname(fileURLToPath(import.meta.url));

// Render sets PORT itself; locally we use 3001 (the Vite proxy points there)
const PORT = process.env.PORT || 3001;

// CLIENT_ORIGIN: the address(es) of the static site allowed to call this API,
// comma-separated, e.g. https://budgets-client.onrender.com
// Not set = any site may call it (fine locally, where Vite's proxy is used anyway)
const allowedOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))           // tolerate a trailing slash
  .filter(Boolean);

// ---------- one-time move of the old budgets.json into the database ----------
async function importOldJsonFile() {
  const oldFile = path.join(here, 'budgets.json');
  let text;
  try {
    text = await readFile(oldFile, 'utf8');
  } catch {
    return;                                          // no old file: nothing to do
  }
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM budgets');
  if (rows[0].n > 0) return;                         // database already has data: never overwrite it

  const budgets = JSON.parse(text);
  if (!isValidBudgetList(budgets)) {
    console.warn('budgets.json is not in the expected format; skipped import');
    return;
  }
  await saveBudgets(budgets);
  await rename(oldFile, oldFile.replace(/\.json$/, '.imported.json'));
  console.log(`Imported ${budgets.length} budget(s) from budgets.json into the database`);
}

await createSchema();
await importOldJsonFile();

const app = express();
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : true }));
app.use(express.json({ limit: '1mb' }));

// health check for Render, and a quick "is it awake?" check in the browser
app.get('/api/health', (req, res) => res.json({ ok: true }));

// GET /api/budgets -> all budgets with their history
app.get('/api/budgets', async (req, res) => {
  try {
    res.json(await loadBudgets());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load budgets' });
  }
});

// PUT /api/budgets -> replace all budgets with the list sent
app.put('/api/budgets', async (req, res) => {
  if (!isValidBudgetList(req.body)) {
    return res.status(400).json({ error: 'Body must be an array of budgets' });
  }
  try {
    await saveBudgets(req.body);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save budgets' });
  }
});

app.listen(PORT, () => {
  console.log(`Budgets API on http://localhost:${PORT} (data in Postgres)`);
  console.log(`Allowed origins: ${allowedOrigins.length ? allowedOrigins.join(', ') : 'any'}`);
});
