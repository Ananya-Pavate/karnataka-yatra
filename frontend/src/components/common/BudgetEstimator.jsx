// ==============================================================================
// Karnataka Trip Budget Estimator Widget
// Calculates realistic group & per-person stay, dining, shared transport,
// activities/entry-ticket, and miscellaneous estimates in INR.
// ==============================================================================
import { useEffect, useMemo, useState } from 'react';
import { Calculator, Minus, Plus, Users } from 'lucide-react';
import {
  MIN_TRAVELLERS,
  MAX_TRAVELLERS,
  TIER_RATES,
  TRANSPORT_MODES,
  normalizeTier,
  calculateTripBudget,
} from '../../utils/tripBudgetCalculator';

export default function BudgetEstimator({
  defaultTier = 'mid-range',
  defaultDays = 3,
  destinationName = 'Karnataka',
}) {
  const [days, setDays] = useState(Math.min(14, Math.max(1, Number(defaultDays) || 3)));
  const [travellers, setTravellers] = useState(1);
  const [travellerError, setTravellerError] = useState('');
  const [tier, setTier] = useState(normalizeTier(defaultTier));
  const [transportMode, setTransportMode] = useState('shared_cab');

  // Re-sync defaults if the user navigates to another destination or selects another package
  useEffect(() => {
    setTier(normalizeTier(defaultTier));
  }, [defaultTier, destinationName]);

  useEffect(() => {
    const nextDays = Math.min(14, Math.max(1, Number(defaultDays) || 3));
    setDays(nextDays);
  }, [defaultDays, destinationName]);

  const handleStepTravellers = (delta) => {
    setTravellers((prev) => {
      const next = prev + delta;
      if (next < MIN_TRAVELLERS) {
        setTravellerError(`Minimum ${MIN_TRAVELLERS} traveller required.`);
        return MIN_TRAVELLERS;
      }
      if (next > MAX_TRAVELLERS) {
        setTravellerError(`Maximum ${MAX_TRAVELLERS} travellers supported.`);
        return MAX_TRAVELLERS;
      }
      setTravellerError('');
      return next;
    });
  };

  const handleTravellerInputChange = (e) => {
    const raw = e.target.value;
    if (raw === '') {
      setTravellerError(`Enter a number between ${MIN_TRAVELLERS} and ${MAX_TRAVELLERS}.`);
      return;
    }
    const parsed = Math.trunc(Number(raw));
    if (!Number.isFinite(parsed) || parsed < MIN_TRAVELLERS) {
      setTravellerError(`Number of travellers must be at least ${MIN_TRAVELLERS}.`);
      setTravellers(MIN_TRAVELLERS);
      return;
    }
    if (parsed > MAX_TRAVELLERS) {
      setTravellerError(`Number of travellers cannot exceed ${MAX_TRAVELLERS}.`);
      setTravellers(MAX_TRAVELLERS);
      return;
    }
    setTravellerError('');
    setTravellers(parsed);
  };

  const estimate = useMemo(
    () =>
      calculateTripBudget({
        travellers,
        days,
        tier,
        transportMode,
        destinationName,
      }),
    [travellers, days, tier, transportMode, destinationName]
  );

  return (
    <div className="rounded-2xl border border-hampi-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 text-hampi-900">
        <Calculator className="w-5 h-5 text-mysore-700" />
        <h3 className="font-serif text-lg font-bold">Trip Budget Estimator</h3>
      </div>
      <p className="mt-1 text-xs text-hampi-700">
        Estimate your {destinationName} getaway costs in INR.
      </p>

      <div className="mt-4 space-y-3.5 text-sm">
        {/* Travel Style */}
        <div>
          <label className="block text-xs font-semibold text-hampi-700 mb-1">Travel Style</label>
          <div className="grid grid-cols-3 gap-1.5">
            {Object.entries(TIER_RATES).map(([key, info]) => (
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
                {info.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Number of Travellers Stepper */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="trip-budget-travellers"
              className="flex items-center gap-1.5 text-xs font-semibold text-hampi-700"
            >
              <Users className="w-3.5 h-3.5 text-ghats-700" />
              Number of Travellers
            </label>
            <span className="text-[11px] text-hampi-600">
              {estimate.roomsRequired} {estimate.roomsRequired === 1 ? 'room' : 'rooms'} (2/room)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Decrease number of travellers"
              onClick={() => handleStepTravellers(-1)}
              disabled={travellers <= MIN_TRAVELLERS}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hampi-200 bg-hampi-50 text-hampi-900 transition hover:bg-hampi-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              id="trip-budget-travellers"
              type="number"
              min={MIN_TRAVELLERS}
              max={MAX_TRAVELLERS}
              step={1}
              value={travellers}
              onChange={handleTravellerInputChange}
              aria-label="Number of Travellers"
              className="h-9 w-full rounded-xl border border-hampi-200 bg-white px-3 text-center text-sm font-bold text-hampi-900 focus:border-ghats-500 focus:outline-none"
            />
            <button
              type="button"
              aria-label="Increase number of travellers"
              onClick={() => handleStepTravellers(1)}
              disabled={travellers >= MAX_TRAVELLERS}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hampi-200 bg-hampi-50 text-hampi-900 transition hover:bg-hampi-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          {travellerError && (
            <p className="mt-1 text-[11px] font-medium text-red-600" role="alert">
              {travellerError}
            </p>
          )}
        </div>

        {/* Trip Duration */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="trip-budget-days" className="text-xs font-semibold text-hampi-700">
              Trip Duration
            </label>
            <span className="text-xs font-bold text-hampi-900">
              {days} {days === 1 ? 'Day' : 'Days'} / {estimate.nights}{' '}
              {estimate.nights === 1 ? 'Night' : 'Nights'}
            </span>
          </div>
          <input
            id="trip-budget-days"
            type="range"
            min="1"
            max="14"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="w-full accent-ghats-500"
          />
        </div>

        {/* Local Transport Arrangement */}
        <div>
          <label
            htmlFor="trip-budget-transport"
            className="block text-xs font-semibold text-hampi-700 mb-1"
          >
            Local Transport Arrangement
          </label>
          <select
            id="trip-budget-transport"
            value={transportMode}
            onChange={(e) => setTransportMode(e.target.value)}
            className="w-full rounded-xl border border-hampi-200 bg-hampi-50 px-3 py-2 text-xs font-medium text-hampi-900 focus:border-ghats-500 focus:bg-white focus:outline-none"
          >
            {Object.entries(TRANSPORT_MODES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Itemized Cost Breakdown */}
        <div className="rounded-xl bg-hampi-50 p-3.5 space-y-2 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-hampi-700">
              Accommodation ({estimate.roomsRequired}{' '}
              {estimate.roomsRequired === 1 ? 'room' : 'rooms'} × {estimate.nights}{' '}
              {estimate.nights === 1 ? 'night' : 'nights'})
            </span>
            <span className="font-semibold text-hampi-900 shrink-0">
              ₹{estimate.breakdown.accommodation.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex justify-between gap-2">
            <span className="text-hampi-700">
              Food & Dining ({travellers} {travellers === 1 ? 'traveller' : 'travellers'} × {days}d)
            </span>
            <span className="font-semibold text-hampi-900 shrink-0">
              ₹{estimate.breakdown.food.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex justify-between gap-2">
            <span className="text-hampi-700">
              Local Transport ({estimate.vehiclePlan.vehicleLabel})
            </span>
            <span className="font-semibold text-hampi-900 shrink-0">
              ₹{estimate.breakdown.localTransport.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex justify-between gap-2">
            <span className="text-hampi-700">
              Activities & Entry Tickets ({travellers} × {days}d)
            </span>
            <span className="font-semibold text-hampi-900 shrink-0">
              ₹{estimate.breakdown.activities.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex justify-between gap-2">
            <span className="text-hampi-700">Other Expenses (tolls, water & misc)</span>
            <span className="font-semibold text-hampi-900 shrink-0">
              ₹{estimate.breakdown.otherExpenses.toLocaleString('en-IN')}
            </span>
          </div>

          {/* Group Total vs Per Person */}
          <div className="border-t border-hampi-200 pt-2.5 mt-2 space-y-1.5">
            <div className="flex items-center justify-between text-sm font-bold text-hampi-900">
              <span>Total Estimated Group Budget</span>
              <span className="text-ghats-700" data-testid="total-group-budget">
                ₹{estimate.totalGroupBudget.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-hampi-200/80">
              <span className="text-[11px] font-semibold text-hampi-700">
                Estimated Cost Per Person
              </span>
              <span className="text-xs font-bold text-hampi-900" data-testid="cost-per-person">
                ₹{estimate.costPerPerson.toLocaleString('en-IN')} / person
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
