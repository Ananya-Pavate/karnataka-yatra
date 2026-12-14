// ==============================================================================
// Image With Clean Fallback Component
// Renders destination/stay photographs with lazy loading & no-referrer policy
// for reliable Wikimedia Commons / external image loading. When an image cannot
// load or is unavailable, displays a clean neutral "Image unavailable" fallback
// rather than a misleading brown gradient placeholder.
// ==============================================================================
import { useState, useEffect } from 'react';
import { ImageOff } from 'lucide-react';

export default function ImageWithFallback({
  src,
  alt,
  title,
  subtitle: _subtitle,
  region: _region,
  className = '',
  isHeroBackground = false,
  ...rest
}) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  if (failed) {
    if (isHeroBackground) {
      return (
        <div
          aria-hidden="true"
          className={`bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-800 ${className}`}
        />
      );
    }

    return (
      <div
        role="img"
        aria-label={alt || title || 'Image unavailable'}
        className={`flex flex-col items-center justify-center gap-1.5 bg-stone-100 p-4 text-center text-stone-500 ${className}`}
      >
        <ImageOff className="h-6 w-6 opacity-70" />
        <span className="text-xs font-medium tracking-wide">Image unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || title || 'Karnataka destination photograph'}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      {...rest}
    />
  );
}
