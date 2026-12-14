// ==============================================================================
// Single-Input Accommodation Budget Filter Component (Per Night)
// Replaces Min-Max inputs & sliders with one "Your Budget Per Night" numeric
// field, Apply Budget button, Clear Budget button, and positive-number validation.
// ==============================================================================
import { useEffect, useState } from 'react';
import { IndianRupee, RotateCcw, Check } from 'lucide-react';

export default function CustomBudgetFilter({
  budget = '',
  onApply,
  onClear,
  compact = false,
  className = '',
}) {
  const [draft, setDraft] = useState(budget !== '' && budget !== null ? String(budget) : '');
  const [error, setError] = useState('');

  const isActive = budget !== '' && budget !== null && Number(budget) > 0;

  useEffect(() => {
    setDraft(budget !== '' && budget !== null ? String(budget) : '');
    setError('');
  }, [budget]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = String(draft).replace(/[₹,\s]/g, '').trim();
    if (!cleaned) {
      setError('Please enter your budget per night (a positive amount in ₹).');
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Please enter a positive budget amount greater than ₹0.');
      return;
    }
    setError('');
    const rounded = Math.round(parsed);
    setDraft(String(rounded));
    if (onApply) onApply(String(rounded));
  };

  const handleClear = () => {
    setDraft('');
    setError('');
    if (onClear) onClear();
    else if (onApply) onApply('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={`rounded-2xl border border-hampi-200 bg-white ${
        compact ? 'p-3.5' : 'p-4'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <IndianRupee className="h-3.5 w-3.5 text-ghats-700" />
          <span className="text-xs font-bold text-hampi-900">Enter Your Budget (₹)</span>
        </div>
        {isActive && (
          <span className="inline-flex items-center gap-1 rounded-full bg-ghats-50 border border-ghats-200 px-2.5 py-0.5 text-[11px] font-semibold text-ghats-900">
            <Check className="h-3 w-3 text-ghats-700" />
            Up to ₹{Number(budget).toLocaleString('en-IN')} / night
          </span>
        )}
      </div>

      <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label
            htmlFor="accommodation-budget-input"
            className="block text-[11px] font-bold text-hampi-700"
          >
            Your Budget Per Night
          </label>
          <div className="mt-1 flex items-center rounded-xl border border-hampi-200 bg-hampi-50/50 px-3 py-2 focus-within:border-ghats-600 focus-within:bg-white">
            <span className="mr-1.5 text-sm font-bold text-hampi-700">₹</span>
            <input
              id="accommodation-budget-input"
              type="number"
              inputMode="numeric"
              min="1"
              step="100"
              value={draft}
              placeholder="e.g. 2500"
              aria-label="Your Budget Per Night"
              onChange={(e) => {
                setDraft(e.target.value);
                if (error) setError('');
              }}
              className="w-full bg-transparent text-sm font-semibold text-hampi-900 outline-none placeholder:font-normal placeholder:text-hampi-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="flex-1 sm:flex-none rounded-xl bg-hampi-900 px-4 py-2.5 text-xs font-bold text-mysore-400 transition hover:bg-hampi-700"
          >
            Apply Budget
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={!isActive && draft === ''}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 rounded-xl border border-hampi-200 bg-hampi-50 px-3.5 py-2.5 text-xs font-semibold text-hampi-800 transition hover:bg-hampi-100 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Budget
          </button>
        </div>
      </div>

      {error && (
        <p className="mt-2 text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
