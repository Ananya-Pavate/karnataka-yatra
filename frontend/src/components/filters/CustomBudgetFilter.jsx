// ==============================================================================
// Custom INR Budget Filter Component (Per Night)
// Allows users to set any custom minimum and maximum budget via range sliders
// and editable numeric INR fields instead of fixed Low / Mid / Luxury tiers.
// ==============================================================================
import { IndianRupee, RotateCcw } from 'lucide-react';

export default function CustomBudgetFilter({
  minBudget = '',
  maxBudget = '',
  onChange,
  maxLimit = 25000,
  step = 250,
  compact = false,
  className = '',
}) {
  const numericMin = minBudget !== '' && Number.isFinite(Number(minBudget)) ? Math.max(0, Number(minBudget)) : 0;
  const numericMax =
    maxBudget !== '' && Number.isFinite(Number(maxBudget))
      ? Math.min(maxLimit, Math.max(0, Number(maxBudget)))
      : maxLimit;
  const isActive = minBudget !== '' || maxBudget !== '';

  const handleMinChange = (raw) => {
    if (raw === '') {
      onChange({ minBudget: '', maxBudget });
      return;
    }
    const parsed = Math.max(0, Math.min(Number(raw) || 0, maxLimit));
    const adjustedMax =
      maxBudget !== '' && Number(maxBudget) < parsed ? String(parsed) : maxBudget;
    onChange({ minBudget: String(parsed), maxBudget: adjustedMax });
  };

  const handleMaxChange = (raw) => {
    if (raw === '') {
      onChange({ minBudget, maxBudget: '' });
      return;
    }
    const parsed = Math.max(0, Math.min(Number(raw) || 0, maxLimit));
    const adjustedMin =
      minBudget !== '' && Number(minBudget) > parsed ? String(parsed) : minBudget;
    onChange({ minBudget: adjustedMin, maxBudget: String(parsed) });
  };

  const handleReset = () => {
    onChange({ minBudget: '', maxBudget: '' });
  };

  return (
    <div
      className={`rounded-2xl border border-hampi-200 bg-white ${
        compact ? 'p-3' : 'p-4'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <IndianRupee className="h-3.5 w-3.5 text-ghats-700" />
          <span className="text-xs font-bold text-hampi-900">Custom Budget (INR / night)</span>
        </div>
        {isActive && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-full bg-hampi-100 px-2.5 py-0.5 text-[11px] font-semibold text-hampi-800 hover:bg-hampi-200"
          >
            <RotateCcw className="h-3 w-3" /> Any Price
          </button>
        )}
      </div>

      {/* Editable Minimum & Maximum Inputs */}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wide text-hampi-600">
            Min Budget (₹ / night)
          </label>
          <div className="mt-1 flex items-center rounded-xl border border-hampi-200 bg-hampi-50/40 px-2.5 py-1.5 focus-within:border-hampi-700 focus-within:bg-white">
            <span className="mr-1 text-xs font-bold text-hampi-600">₹</span>
            <input
              type="number"
              min={0}
              max={maxLimit}
              step={100}
              value={minBudget}
              placeholder="0"
              aria-label="Minimum budget per night in INR"
              onChange={(e) => handleMinChange(e.target.value)}
              className="w-full bg-transparent text-xs font-semibold text-hampi-900 outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wide text-hampi-600">
            Max Budget (₹ / night)
          </label>
          <div className="mt-1 flex items-center rounded-xl border border-hampi-200 bg-hampi-50/40 px-2.5 py-1.5 focus-within:border-hampi-700 focus-within:bg-white">
            <span className="mr-1 text-xs font-bold text-hampi-600">₹</span>
            <input
              type="number"
              min={0}
              max={maxLimit}
              step={100}
              value={maxBudget}
              placeholder={`${maxLimit.toLocaleString('en-IN')}+`}
              aria-label="Maximum budget per night in INR"
              onChange={(e) => handleMaxChange(e.target.value)}
              className="w-full bg-transparent text-xs font-semibold text-hampi-900 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Synchronized Range Sliders */}
      <div className="mt-3 space-y-2">
        <div className="flex items-center gap-3">
          <span className="w-12 text-[10px] font-semibold text-hampi-600">Min: ₹{numericMin.toLocaleString('en-IN')}</span>
          <input
            type="range"
            min={0}
            max={maxLimit}
            step={step}
            value={numericMin}
            aria-label="Minimum budget slider"
            onChange={(e) => handleMinChange(e.target.value)}
            className="h-1.5 flex-1 cursor-pointer accent-ghats-700"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="w-12 text-[10px] font-semibold text-hampi-600">
            Max: {maxBudget === '' ? 'Any' : `₹${numericMax.toLocaleString('en-IN')}`}
          </span>
          <input
            type="range"
            min={0}
            max={maxLimit}
            step={step}
            value={numericMax}
            aria-label="Maximum budget slider"
            onChange={(e) => handleMaxChange(e.target.value)}
            className="h-1.5 flex-1 cursor-pointer accent-hampi-900"
          />
        </div>
      </div>
    </div>
  );
}
