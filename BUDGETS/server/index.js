import express from 'express'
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

// the built React app (client/dist), served in production
const CLIENT_DIST = path.join(here, '..', 'client', 'dist');

const app = express();
app.use(express.json({ limit: '1mb' }));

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

// everything that isn't /api: the React page and its assets
app.use(express.static(CLIENT_DIST));
app.use((req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));

app.listen(PORT, () => {
  console.log(`Budgets app on http://localhost:${PORT} -> ${DATA_FILE}`);
});
