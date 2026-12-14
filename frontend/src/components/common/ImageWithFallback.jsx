// ==============================================================================
// Image With Gradient Card Placeholder Fallback
// Loads local /images/<type>/<slug>.jpg when available; until a real photo
// is added to frontend/public/images/, displays a rich Karnataka-themed
// gradient card with the place/item name instead of repeating another photo.
// ==============================================================================
import { useState, useEffect } from 'react';

const REGION_GRADIENTS = {
  'North Karnataka': 'from-hampi-900 via-amber-800 to-hampi-500',
  'South Karnataka': 'from-ghats-900 via-ghats-700 to-mysore-700',
  Coastal: 'from-sky-900 via-teal-800 to-ghats-700',
  Malnad: 'from-ghats-900 via-ghats-700 to-emerald-600',
  'Old Mysore': 'from-hampi-900 via-hampi-700 to-mysore-700',
  'Bengaluru region': 'from-ghats-900 via-hampi-900 to-mysore-700',
};

export default function ImageWithFallback({
  src,
  alt,
  title,
  subtitle,
  region,
  className = '',
  isHeroBackground = false,
  ...rest
}) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);
  const gradient = REGION_GRADIENTS[region] || 'from-hampi-900 via-hampi-700 to-ghats-700';

  if (failed) {
    if (isHeroBackground) {
      return (
        <div
          aria-hidden="true"
          className={`bg-gradient-to-br ${gradient} ${className}`}
        />
      );
    }

    return (
      <div
        role="img"
        aria-label={alt || title || 'Karnataka landmark'}
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${gradient} p-4 text-center text-white ${className}`}
      >
        <span className="font-serif text-lg sm:text-xl font-bold leading-snug text-mysore-400 drop-shadow">
          {title || alt || 'One State Many Worlds'}
        </span>
        {subtitle && (
          <span className="mt-1 text-xs font-medium text-hampi-100/90">{subtitle}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || title || 'Karnataka tourism landmark'}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
      {...rest}
    />
  );
}
