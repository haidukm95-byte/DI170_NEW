import express from 'express'
import cors from 'cors'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url));

// Render sets PORT itself; locally we use 3001 (the Vite proxy points there)
const PORT = process.env.PORT || 3001;

// DATA_DIR lets Render keep budgets.json on a persistent disk;
// locally it defaults to this server folder
const DATA_DIR = process.env.DATA_DIR || here;
const DATA_FILE = path.join(DATA_DIR, 'budgets.json');
const TMP_FILE = DATA_FILE + '.tmp';
await mkdir(DATA_DIR, { recursive: true });

// CLIENT_ORIGIN: the address(es) of the static site allowed to call this API,
// comma-separated, e.g. https://budgets-client.onrender.com
// Not set = any site may call it (fine locally, where Vite's proxy is used anyway)
const allowedOrigins = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))           // tolerate a trailing slash
  .filter(Boolean);

const app = express();
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : true }));
app.use(express.json({ limit: '1mb' }));

// health check for Render, and a quick "is it awake?" check in the browser
app.get('/api/health', (req, res) => res.json({ ok: true }));

// GET /api/budgets -> the saved array ([] if nothing saved yet)
app.get('/api/budgets', async (req, res) => {
  try {
    const text = await readFile(DATA_FILE, 'utf8');
    res.json(JSON.parse(text));
  } catch (err) {
    if (err.code === 'ENOENT') return res.json([]);   // first run: no file yet
    console.error(err);
    res.status(500).json({ error: 'Could not read budgets.json' });
  }
});

// PUT /api/budgets -> replace the whole file with the array sent
app.put('/api/budgets', async (req, res) => {
  if (!Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Body must be an array of budgets' });
  }
  try {
    // write to a temp file first, then swap it in, so a crash mid-write
    // never leaves a half-written budgets.json behind
    await writeFile(TMP_FILE, JSON.stringify(req.body, null, 2));
    await rename(TMP_FILE, DATA_FILE);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not write budgets.json' });
  }
});

app.listen(PORT, () => {
  console.log(`Budgets API on http://localhost:${PORT} -> ${DATA_FILE}`);
  console.log(`Allowed origins: ${allowedOrigins.length ? allowedOrigins.join(', ') : 'any'}`);
});
