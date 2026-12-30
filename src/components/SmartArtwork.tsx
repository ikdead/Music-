import { useState, useEffect } from 'react';
import { Disc3 } from 'lucide-react';
import { pickFallbackArtwork, isSafeImageUrl } from '../utils/musicHelpers';

interface SmartArtworkProps {
  src?: string;
  fallbackSrc?: string;
  seed: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
  rounded?: string;
}

/**
 * High-resolution resilient artwork component.
 * Upgrades gracefully from HD -> fallback -> curated architectural cover so
 * broken image frames never appear.
 */
export function SmartArtwork({
  src,
  fallbackSrc,
  seed,
  alt,
  className = '',
  imgClassName = '',
  loading = 'lazy',
  rounded = 'rounded-2xl',
}: SmartArtworkProps) {
  const candidates = [
    src && isSafeImageUrl(src) ? src : '',
    fallbackSrc && isSafeImageUrl(fallbackSrc) ? fallbackSrc : '',
    pickFallbackArtwork(seed),
  ].filter((url, idx, arr) => Boolean(url) && arr.indexOf(url) === idx);

  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(true);
  const [allFailed, setAllFailed] = useState(false);

  const candidateKey = candidates.join('|');
  useEffect(() => {
    setIndex(0);
    setAllFailed(false);
  }, [candidateKey]);

  const currentUrl = candidates[index];

  const handleError = () => {
    if (index + 1 < candidates.length) {
      setIndex((prev) => prev + 1);
    } else {
      setAllFailed(true);
    }
  };

  return (
    <div
      className={`relative overflow-hidden bg-slate-200/70 dark:bg-slate-800/70 ${rounded} ${className}`}
    >
      {!allFailed && currentUrl ? (
        <img
          src={currentUrl}
          alt={alt}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={handleError}
          className={`h-full w-full object-cover transition-opacity duration-250 ease-out ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName}`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300 text-slate-500 dark:from-slate-800 dark:to-slate-900 dark:text-slate-400">
          <Disc3 className="h-8 w-8 stroke-[1.5]" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
