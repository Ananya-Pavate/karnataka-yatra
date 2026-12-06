// ==============================================================================
// Karnataka Trip Budget Estimator Widget
// Calculates realistic stay, dining, local transport, and entry fee estimates.
// ==============================================================================
import { useState } from 'react';
import { Calculator } from 'lucide-react';

const TIER_COSTS = {
  budget: { stay: 1800, food: 650, local: 700, label: 'Backpacker / Budget' },
  'mid-range': { stay: 4200, food: 1200, local: 1400, label: 'Boutique / Mid-Range' },
  luxury: { stay: 9500, food: 2500, local: 2800, label: 'Luxury Resort / Palace' },
};

export default function BudgetEstimator({ defaultTier = 'mid-range', destinationName = 'Karnataka' }) {
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(2);
  const [tier, setTier] = useState(TIER_COSTS[defaultTier] ? defaultTier : 'mid-range');

  const cfg = TIER_COSTS[tier];
  const roomsNeeded = Math.ceil(travelers / 2);
  const stayCost = cfg.stay * roomsNeeded * Math.max(days - 1, 1);
  const foodCost = cfg.food * travelers * days;
  const localCost = cfg.local * days;
  const total = stayCost + foodCost + localCost;

  return (
    <div className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 text-hampi-900">
        <Calculator className="w-5 h-5 text-mysore-700" />
        <h3 className="font-serif text-lg font-bold">Trip Budget Estimator</h3>
      </div>
      <p className="mt-1 text-xs text-hampi-700">Estimate your {destinationName} getaway costs in INR.</p>

      <div className="mt-4 space-y-3 text-sm">
        <div>
          <label className="block text-xs font-semibold text-hampi-700 mb-1">Travel Style</label>
          <div className="grid grid-cols-3 gap-1.5">
            {Object.entries(TIER_COSTS).map(([key, info]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTier(key)}
                className={`rounded-lg px-2 py-1.5 text-xs font-semibold border transition ${
                  tier === key
                    ? 'bg-hampi-900 text-mysore-400 border-hampi-900'
                    : 'bg-hampi-50 text-hampi-700 border-hampi-200 hover:bg-hampi-100'
                }`}
              >
                {key === 'mid-range' ? 'Mid-Range' : key.charAt(0).toUpperCase() + key.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-hampi-700 mb-1">Days: {days}</label>
            <input
              type="range"
              min="1"
              max="10"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="w-full accent-ghats-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-hampi-700 mb-1">Travelers: {travelers}</label>
            <input
              type="range"
              min="1"
              max="8"
              value={travelers}
              onChange={(e) => setTravelers(Number(e.target.value))}
              className="w-full accent-ghats-500"
            />
          </div>
        </div>

        <div className="rounded-xl bg-hampi-50 p-3 space-y-1 text-xs">
          <div className="flex justify-between">
            <span>Stay ({roomsNeeded} room × {Math.max(days - 1, 1)} night)</span>
            <span className="font-semibold">₹{stayCost.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex justify-between">
            <span>Local Cuisine & Dining</span>
            <span className="font-semibold">₹{foodCost.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex justify-between">
            <span>Local Sightseeing & Transport</span>
            <span className="font-semibold">₹{localCost.toLocaleString('en-IN')}</span>
          </div>
          <div className="flex justify-between border-t border-hampi-200 pt-2 text-sm font-bold text-hampi-900">
            <span>Estimated Total</span>
            <span className="text-ghats-700">₹{total.toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
