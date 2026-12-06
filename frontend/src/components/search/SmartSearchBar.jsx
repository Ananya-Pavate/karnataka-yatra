// ==============================================================================
// Smart Region Search Bar with Fuzzy English + Kannada Autocomplete
// Handles typos ("Mysoor", "Chikmagalur"), alternate names, towns ("Haveri"),
// and Kannada script ("ಹಂಪಿ", "ಮೈಸೂರು").
// ==============================================================================
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, Building2, Compass } from 'lucide-react';
import api from '../../api/client';

export default function SmartSearchBar({
  initialQuery = '',
  onSearchSubmit,
  placeholder = 'Search Hampi, Mysoor, ಹಂಪಿ, Haveri, Coorg...',
  compact = false,
  buttonClassName = 'bg-hampi-900 text-mysore-400 hover:bg-hampi-700',
  buttonStyle,
}) {
  const [query, setQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const wrapperRef = useRef(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(`/search/autocomplete?q=${encodeURIComponent(query.trim())}`);
        setSuggestions(data.suggestions || []);
      } catch {
        setSuggestions([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const submitQuery = (text) => {
    const trimmed = (text ?? query).trim();
    setOpen(false);
    if (onSearchSubmit) {
      onSearchSubmit(trimmed);
    } else {
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    }
  };

  const handleSelectSuggestion = (item) => {
    setOpen(false);
    if (item.type === 'resort' && item.slug) {
      navigate(`/resorts/${item.slug}`);
      return;
    }
    const term = item.rawName || item.name;
    setQuery(term);
    submitQuery(term);
  };

  return (
    <div ref={wrapperRef} className="relative w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuery();
        }}
        className={`flex items-center overflow-hidden rounded-2xl border border-hampi-200 bg-white shadow-lg ${
          compact ? 'p-1.5' : 'p-2'
        }`}
      >
        <Search className="ml-3 h-5 w-5 shrink-0 text-hampi-500" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          aria-label="Search Karnataka destinations, districts, or resorts"
          className="w-full bg-transparent px-3 py-2 text-sm sm:text-base text-hampi-900 placeholder-hampi-500/60 focus:outline-none"
        />
        <button
          type="submit"
          style={buttonStyle}
          className={`shrink-0 rounded-xl px-5 py-2.5 text-sm font-bold transition ${buttonClassName}`}
        >
          Explore
        </button>
      </form>

      {open && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-hampi-200 bg-white p-2 shadow-2xl z-50">
          <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-hampi-500">
            {query.trim() ? 'Smart Matches (English & ಕನ್ನಡ)' : 'Popular Karnataka Places'}
          </p>
          {suggestions.map((item, idx) => (
            <button
              key={`${item.type}-${item.name}-${idx}`}
              type="button"
              onClick={() => handleSelectSuggestion(item)}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left hover:bg-hampi-50 transition"
            >
              <div className="flex items-center gap-3">
                {item.type === 'resort' ? (
                  <Building2 className="h-4 w-4 text-mysore-700 shrink-0" />
                ) : item.type === 'destination' ? (
                  <Compass className="h-4 w-4 text-ghats-500 shrink-0" />
                ) : (
                  <MapPin className="h-4 w-4 text-hampi-500 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-semibold text-hampi-900">
                    {item.name}
                    {item.name_kn && (
                      <span className="ml-2 text-xs font-normal text-hampi-700">
                        ({item.name_kn})
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-hampi-700">
                    {item.district} • {item.region}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-hampi-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-hampi-700">
                {item.type}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
