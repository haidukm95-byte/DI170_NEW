import { useEffect, useRef, useState } from 'react'
import './App.css'
import Budget from './Budget'
import { HISTORY_LIMIT, round2 } from './budgetUtils'

// VITE_API_URL: the server's address, set on Render at build time,
// e.g. https://budgets-api.onrender.com
// Locally it's empty, so '/api/budgets' goes through Vite's proxy to port 3001
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const API = `${API_BASE}/api/budgets`;

function App() {
  // [{ id, name, currency, balance, history: [{ id, value, note, date }] }]
  const [budgets, setBudgets] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [saveError, setSaveError] = useState('');
  const saveQueue = useRef(Promise.resolve());

  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('');
  const [error, setError] = useState('');

  // --- load budgets.json once on start ---
  useEffect(() => {
    fetch(API)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        setBudgets(data);
        setLoaded(true);
      })
      .catch(() => setSaveError(API_BASE
        ? 'Cannot reach the server. Wait a minute and reload the page.'
        : 'Cannot reach the server. Start it with "npm run dev" in the server folder, then reload.'));
  }, []);

  // --- save budgets.json after every change ---
  useEffect(() => {
    if (!loaded) return;                             // never overwrite the file before it was read
    const body = JSON.stringify(budgets);
    // chain the saves so an older one can never finish after a newer one
    saveQueue.current = saveQueue.current
      .then(() => fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }))
      .then((res) => {
        if (!res.ok) throw new Error();
        setSaveError('');
      })
      .catch(() => setSaveError('Last change was not saved: the server did not respond.'));
  }, [budgets, loaded]);

  const toggleAddForm = () => {
    setShowAddForm((s) => !s);
    setError('');
  };

  const submitBudget = () => {
    if (!name.trim() || !currency.trim()) {
      setError('Enter both a name and a currency');
      return;
    }
    setBudgets((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: name.trim(),
        currency: currency.trim().toUpperCase(),
        balance: 0,
        history: [],
      },
    ]);
    setName('');
    setCurrency('');
    setError('');
    setShowAddForm(false);                           // form vanishes until next click
  };

  const renameBudget = (id, newName) => {
    setBudgets((prev) => prev.map((b) => (b.id === id ? { ...b, name: newName } : b)));
  };

  const deleteBudget = (id) => {
    setBudgets((prev) => prev.filter((b) => b.id !== id));
  };

  const addOperation = (id, operation) => {
    setBudgets((prev) => prev.map((b) => (
      b.id === id
        ? {
            ...b,
            balance: round2(b.balance + operation.value),
            history: [operation, ...b.history].slice(0, HISTORY_LIMIT),
          }
        : b
    )));
  };

  return (
    <>
      <div className="top">
        <h1>Budgets</h1>
        <button type="button" className="budget-add" onClick={toggleAddForm} disabled={!loaded}>
          {showAddForm ? 'Cancel' : 'Add new budget'}
        </button>

        {saveError && <p className="budget-message">{saveError}</p>}

        {showAddForm && (
          <div className="budget-add-container">
            <label>
              Enter your budget`s name
              <input
                className="budget-add-name"
                type="text"
                placeholder="Name..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </label>
            <label>
              Enter your budget`s currency
              <input
                className="budget-add-currency"
                type="text"
                placeholder="Currency..."
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitBudget()}
              />
            </label>
            <button type="button" className="budget-add-submit" onClick={submitBudget}>
              Create
            </button>
            {error && <p className="budget-message">{error}</p>}
          </div>
        )}
      </div>

      <div className="main">
        {!loaded && !saveError && (
          <p className="empty">Loading budgets… (a sleeping free server can take up to a minute to wake)</p>
        )}
        {loaded && budgets.length === 0 && (
          <p className="empty">No budgets yet. Click "Add new budget" to start.</p>
        )}
        {budgets.map((b) => (
          <Budget
            key={b.id}
            budget={b}
            onRename={renameBudget}
            onDelete={deleteBudget}
            onOperation={addOperation}
          />
        ))}
      </div>
    </>
  )
}

export default App
