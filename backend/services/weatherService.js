// ==============================================================================
// Open-Meteo Weather Service
// Fetches current conditions and 3-day forecast for any Karnataka lat/lng
// with a lightweight in-memory 15-minute cache.
// ==============================================================================

const weatherCache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

const WMO_CODES = {
  0: { label: 'Clear Sky', icon: 'sun' },
  1: { label: 'Mainly Clear', icon: 'sun-cloud' },
  2: { label: 'Partly Cloudy', icon: 'cloud-sun' },
  3: { label: 'Overcast', icon: 'cloud' },
  45: { label: 'Misty / Fog', icon: 'fog' },
  48: { label: 'Dense Mist', icon: 'fog' },
  51: { label: 'Light Drizzle', icon: 'rain' },
  53: { label: 'Moderate Drizzle', icon: 'rain' },
  61: { label: 'Light Rain', icon: 'rain' },
  63: { label: 'Moderate Rain', icon: 'rain' },
  65: { label: 'Heavy Monsoon Rain', icon: 'heavy-rain' },
  80: { label: 'Rain Showers', icon: 'rain' },
  95: { label: 'Thunderstorm', icon: 'storm' },
};

const getWeatherByCoords = async (latitude, longitude) => {
  const lat = Number(latitude).toFixed(2);
  const lon = Number(longitude).toFixed(2);
  const cacheKey = `${lat},${lon}`;

  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Asia%2FKolkata&forecast_days=4`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const json = await response.json();
    const currentCode = json.current?.weather_code ?? 0;
    const codeInfo = WMO_CODES[currentCode] || { label: 'Pleasant Weather', icon: 'sun-cloud' };

    const formatted = {
      available: true,
      current: {
        temperatureC: Math.round(json.current?.temperature_2m ?? 26),
        humidity: json.current?.relative_humidity_2m ?? 60,
        windSpeedKmh: Math.round(json.current?.wind_speed_10m ?? 10),
        weatherCode: currentCode,
        condition: codeInfo.label,
        icon: codeInfo.icon,
      },
      daily: (json.daily?.time || []).map((date, idx) => {
        const dCode = json.daily.weather_code?.[idx] ?? 0;
        const dInfo = WMO_CODES[dCode] || { label: 'Clear', icon: 'sun' };
        return {
          date,
          maxTempC: Math.round(json.daily.temperature_2m_max?.[idx] ?? 29),
          minTempC: Math.round(json.daily.temperature_2m_min?.[idx] ?? 19),
          condition: dInfo.label,
          icon: dInfo.icon,
        };
      }),
    };

    weatherCache.set(cacheKey, { fetchedAt: Date.now(), data: formatted });
    return formatted;
  } catch (error) {
    return {
      available: false,
      message: 'Live weather temporarily unavailable',
      error: error.message,
    };
  }
};

module.exports = {
  getWeatherByCoords,
};
