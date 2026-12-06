// ==============================================================================
// Open-Meteo Destination Weather Widget
// ==============================================================================
import { Sun, Cloud, CloudRain, Wind, Droplets } from 'lucide-react';

const WeatherIcon = ({ icon }) => {
  if (icon === 'rain' || icon === 'heavy-rain' || icon === 'storm') {
    return <CloudRain className="w-6 h-6 text-ghats-500" />;
  }
  if (icon === 'cloud' || icon === 'fog') {
    return <Cloud className="w-6 h-6 text-hampi-500" />;
  }
  return <Sun className="w-6 h-6 text-mysore-500" />;
};

export default function WeatherWidget({ weather, placeName }) {
  if (!weather || !weather.available) {
    return (
      <div className="rounded-2xl border border-hampi-200 bg-white p-5">
        <h3 className="font-serif text-lg font-bold text-hampi-900">Weather Forecast</h3>
        <p className="mt-2 text-sm text-hampi-700">Live Open-Meteo forecast is loading or temporarily offline.</p>
      </div>
    );
  }

  const { current, daily = [] } = weather;

  return (
    <div className="rounded-2xl border border-hampi-200 bg-gradient-to-br from-white to-hampi-100/70 p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ghats-700">
            Live Open-Meteo Weather
          </p>
          <h3 className="font-serif text-lg font-bold text-hampi-900">{placeName}</h3>
        </div>
        <WeatherIcon icon={current.icon} />
      </div>

      <div className="mt-4 flex items-baseline gap-3">
        <span className="text-4xl font-bold text-hampi-900">{current.temperatureC}°C</span>
        <span className="text-sm font-medium text-hampi-700">{current.condition}</span>
      </div>

      <div className="mt-3 flex gap-4 text-xs text-hampi-700">
        <span className="flex items-center gap-1">
          <Droplets className="w-3.5 h-3.5 text-ghats-500" /> {current.humidity}% Humidity
        </span>
        <span className="flex items-center gap-1">
          <Wind className="w-3.5 h-3.5 text-hampi-500" /> {current.windSpeedKmh} km/h Wind
        </span>
      </div>

      {daily.length > 0 && (
        <div className="mt-4 grid grid-cols-4 gap-2 border-t border-hampi-200 pt-3">
          {daily.slice(0, 4).map((day) => (
            <div key={day.date} className="text-center rounded-lg bg-white/80 p-2">
              <p className="text-[11px] font-medium text-hampi-700">
                {new Date(day.date).toLocaleDateString('en-IN', { weekday: 'short' })}
              </p>
              <p className="mt-1 text-xs font-bold text-hampi-900">
                {day.maxTempC}° / {day.minTempC}°
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
