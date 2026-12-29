import { useState } from 'react'
import { HISTORY_LIMIT, round2 } from './budgetUtils'

function Budget({ budget, onRename, onDelete, onOperation }) {
  const { balance, history } = budget;              // history: newest first, max 30
  const [amount, setAmount] = useState('');
  const [bookmark, setBookmark] = useState('');
  const [message, setMessage] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // --- amount input: negatives are never allowed in ---
  const handleAmountKeyDown = (e) => {
    if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
  };

  const handleAmountChange = (e) => {
    const value = e.target.value;
    if (value !== '' && Number(value) < 0) return;   // e.g. pasted "-50"
    setAmount(value);
    setMessage('');
  };

  // --- debit / credit ---
  const applyOperation = (sign) => {
    const value = Number(amount);
    if (amount === '' || value === 0) {
      setMessage('Enter amount above zero!');
      return;
    }

    const operation = {
      id: crypto.randomUUID(),
      value: round2(value * sign),
      note: bookmark.trim(),
      date: new Date().toISOString(),                // stored as UTC, shown in local time
    };

    onOperation(budget.id, operation);
    setAmount('');
    setBookmark('');
    setMessage('');
  };

  // --- edit name ---
  const startEditName = () => {
    setNewName(budget.name);
    setEditingName(true);
  };

  const applyNewName = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onRename(budget.id, trimmed);
    setEditingName(false);
  };

  return (
    <div className="budget">
      <div className="budget-header">
        <h2 className="budget-name">{budget.name}</h2>
        <div className="budget-actions">
          <button type="button" className="budget-edit-name" onClick={startEditName}>
            Edit name
          </button>
          <button type="button" className="budget-delete" onClick={() => setConfirmDelete(true)}>
            Delete budget
          </button>
        </div>
      </div>

      {editingName && (
        <div className="budget-edit-name-row">
          <input
            name="budget-edit-name-input"
            className="budget-edit-name-input"
            type="text"
            placeholder="Enter new name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyNewName()}
            autoFocus
          />
          <button type="button" className="budget-edit-name-apply" onClick={applyNewName}>
            Apply
          </button>
        </div>
      )}

      {confirmDelete && (
        <div className="budget-delete-window">
          <p>Are you sure? All data will be lost!</p>
          <button type="button" className="budget-delete-yes" onClick={() => onDelete(budget.id)}>
            Yes
          </button>
          <button type="button" className="budget-delete-no" onClick={() => setConfirmDelete(false)}>
            No
          </button>
        </div>
      )}

      <div className={`budget-balance ${balance < 0 ? 'negative' : ''}`}>
        {balance} {budget.currency}
      </div>

      <div className="budget-form">
        <input
          className="budget-amount"
          type="number"
          min="0"
          step="any"
          placeholder="Enter amount to debit or credit..."
          value={amount}
          onChange={handleAmountChange}
          onKeyDown={handleAmountKeyDown}
        />
        <input
          className="budget-bookmark"
          type="text"
          placeholder="Your explanation (optional)..."
          value={bookmark}
          onChange={(e) => setBookmark(e.target.value)}
        />
        <div className="budget-buttons">
          <button type="button" className="budget-debit" onClick={() => applyOperation(1)}>
            Debit
          </button>
          <button type="button" className="budget-credit" onClick={() => applyOperation(-1)}>
            Credit
          </button>
        </div>
        {message && <p className="budget-message">{message}</p>}
      </div>

      <button
        type="button"
        className="budget-history-toggle"
        onClick={() => setShowHistory((s) => !s)}
        disabled={history.length === 0}
      >
        {showHistory ? '▲ Hide' : '▼ Show'} history ({history.length}/{HISTORY_LIMIT})
      </button>

      {showHistory && history.length > 0 && (
        <div className="budget-history">
          {history.map((op) => (
            <div key={op.id} className="budget-history-row">
              <span className={op.value > 0 ? 'op-debit' : 'op-credit'}>
                {op.value > 0 ? '+' : ''}{op.value} {budget.currency}
              </span>
              <span className="op-note">{op.note || '—'}</span>
              <span className="op-date">{new Date(op.date).toLocaleString('en-GB')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default Budget
