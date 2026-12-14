// ==============================================================================
// User Location Context
// - Strictly requests browser Geolocation ONLY when user clicks "Use My Current Location"
// - Supports manual city / area / PIN code fallback when permission is denied or unavailable
// - Persists active location across pages so distances update everywhere immediately
// ==============================================================================
import { createContext, useContext, useState, useCallback } from 'react';
import api from '../api/client';
import { hasValidCoords } from '../utils/distance';

const STORAGE_KEY = 'osmw_user_location_v1';

const loadSavedLocation = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && hasValidCoords(parsed.latitude, parsed.longitude)) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
};

const LocationContext = createContext(null);

export function LocationProvider({ children }) {
  const [userLocation, setUserLocationState] = useState(loadSavedLocation);
  // status: 'idle' | 'locating' | 'granted' | 'denied' | 'unavailable' | 'manual'
  const [status, setStatus] = useState(() => (loadSavedLocation() ? 'manual' : 'idle'));
  const [errorMsg, setErrorMsg] = useState('');

  const saveLocation = useCallback((loc, nextStatus) => {
    setUserLocationState(loc);
    setStatus(nextStatus);
    setErrorMsg('');
    try {
      if (loc) localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const requestCurrentLocation = useCallback(() => {
    setErrorMsg('');

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      setErrorMsg(
        'Location services are not available in this browser. Enter your city, area, or PIN code below.'
      );
      return;
    }

    setStatus('locating');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(6));
        const longitude = Number(pos.coords.longitude.toFixed(6));

        let label = `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;
        try {
          const { data } = await api.get(
            `/location/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
          );
          if (data?.label) label = data.label;
        } catch {
          // keep coordinates fallback label
        }

        saveLocation({ latitude, longitude, label, source: 'gps' }, 'granted');
      },
      (err) => {
        if (err?.code === 1) {
          setStatus('denied');
          setErrorMsg(
            'Location permission was denied. You can enter your city, area, or 6-digit PIN code manually below.'
          );
        } else if (err?.code === 2 || err?.code === 3) {
          setStatus('unavailable');
          setErrorMsg(
            'Unable to detect your current location right now. Enter your city, area, or PIN code manually below.'
          );
        } else {
          setStatus('unavailable');
          setErrorMsg(
            'Location could not be retrieved. Please enter your city, area, or PIN code manually.'
          );
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  }, [saveLocation]);

  const setManualLocation = useCallback(
    async (query) => {
      const q = String(query || '').trim();
      if (q.length < 2) {
        setErrorMsg('Please enter a city, area, or 6-digit PIN code.');
        return { ok: false };
      }

      setStatus('locating');
      setErrorMsg('');
      try {
        const { data } = await api.get(`/location/geocode?q=${encodeURIComponent(q)}`);
        if (data?.location && hasValidCoords(data.location.latitude, data.location.longitude)) {
          const loc = {
            latitude: data.location.latitude,
            longitude: data.location.longitude,
            label: data.location.label,
            source: 'manual',
          };
          saveLocation(loc, 'manual');
          return { ok: true, location: loc };
        }
        setStatus('unavailable');
        setErrorMsg(`Could not find "${q}". Try a nearby city, district, or PIN code.`);
        return { ok: false };
      } catch (err) {
        setStatus('unavailable');
        setErrorMsg(
          err.response?.data?.message ||
            `Could not locate "${q}". Please try another city, area, or 6-digit PIN code.`
        );
        return { ok: false };
      }
    },
    [saveLocation]
  );

  const clearLocation = useCallback(() => {
    saveLocation(null, 'idle');
  }, [saveLocation]);

  return (
    <LocationContext.Provider
      value={{
        userLocation,
        status,
        errorMsg,
        requestCurrentLocation,
        setManualLocation,
        clearLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useUserLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    return {
      userLocation: null,
      status: 'idle',
      errorMsg: '',
      requestCurrentLocation: () => {},
      setManualLocation: async () => ({ ok: false }),
      clearLocation: () => {},
    };
  }
  return ctx;
}
