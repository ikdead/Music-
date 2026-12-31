import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { parseLrcLyrics, getActiveLyricIndex, getLyricLineProgress } from '../utils/musicHelpers';

interface SyncedLyricsViewProps {
  syncedLyrics: string | null;
  plainLyrics: string | null;
  source?: string;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  loading: boolean;
  onSeek: (seconds: number) => void;
}

/**
 * Apple Music / open-source LRCLIB style synchronized lyrics renderer:
 * - Smooth spring focus scale & depth-of-field blur on surrounding lines
 * - GPU-composited left-to-right ink sweep fill across the singing line
 * - Auto-centers active line; yields gently when user scrolls manually
 * - Tap any lyric line to seek right to that moment
 */
export function SyncedLyricsView({
  syncedLyrics,
  plainLyrics,
  source,
  currentTime,
  duration,
  isPlaying,
  loading,
  onSeek,
}: SyncedLyricsViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [userScrolling, setUserScrolling] = useState(false);
  const scrollTimerRef = useRef<number | null>(null);

  const lines = useMemo(() => parseLrcLyrics(syncedLyrics), [syncedLyrics]);
  const hasSynced = lines.length > 0;
  const activeIndex = useMemo(
    () => (hasSynced ? getActiveLyricIndex(lines, currentTime) : -1),
    [hasSynced, lines, currentTime]
  );

  // Smoothly auto-center active line when playback advances
  useEffect(() => {
    if (!hasSynced || userScrolling) return;
    const container = containerRef.current;
    if (!container) return;
    if (activeIndex < 0) {
      container.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const lineEl = lineRefs.current[activeIndex];
    if (!lineEl) return;

    const targetTop = lineEl.offsetTop - container.clientHeight * 0.28 + lineEl.clientHeight / 2;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    });
  }, [activeIndex, hasSynced, userScrolling]);

  const handleManualScroll = () => {
    setUserScrolling(true);
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 3800);
  };

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4 py-3">
        {[74, 92, 62, 86, 68, 82].map((w, idx) => (
          <div
            key={idx}
            className="h-7 animate-pulse rounded-xl bg-slate-900/8 dark:bg-white/10"
            style={{ width: `${w}%` }}
          />
        ))}
      </div>
    );
  }

  if (hasSynced) {
    return (
      <div className="relative h-full min-h-0">
        {/* Bottom-only fade so upper lyric lines are never clipped or hidden */}
        <div
          ref={containerRef}
          onWheel={handleManualScroll}
          onTouchMove={handleManualScroll}
          data-testid="lyrics-scroll-container"
          className="clean-scroll relative h-full overflow-y-auto overscroll-contain px-1 pb-24 pt-2"
          style={{
            maskImage: 'linear-gradient(to bottom, black 0%, black 88%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, black 88%, transparent 100%)',
          }}
        >
          <div className="space-y-3.5">
            {lines.map((line, idx) => {
              const isActive = idx === activeIndex;
              const isPast = activeIndex >= 0 && idx < activeIndex;
              const isIntro = activeIndex < 0;
              const distance = activeIndex >= 0 ? Math.abs(idx - activeIndex) : idx;
              const progress = isActive
                ? getLyricLineProgress(lines, idx, currentTime, duration)
                : isPast
                  ? 1
                  : 0;

              if (!line.text) {
                return (
                  <div
                    key={`${line.time}-${idx}`}
                    className="flex items-center gap-1.5 py-2"
                    aria-hidden="true"
                  >
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={{
                          scale: isActive && isPlaying ? [0.75, 1.25, 0.75] : 0.75,
                          opacity: isActive ? [0.35, 0.9, 0.35] : 0.22,
                        }}
                        transition={{
                          repeat: isActive && isPlaying ? Infinity : 0,
                          duration: 1.1,
                          delay: dot * 0.2,
                        }}
                        className="h-2 w-2 rounded-full bg-slate-900 dark:bg-white"
                      />
                    ))}
                  </div>
                );
              }

              const blurPx =
                userScrolling || isActive || isIntro || idx <= 1
                  ? 0
                  : Math.min(0.85, distance * 0.25);
              const targetOpacity = userScrolling
                ? isActive
                  ? 1
                  : 0.78
                : isIntro
                  ? Math.max(0.58, 0.96 - idx * 0.08)
                  : isActive
                    ? 1
                    : isPast
                      ? Math.max(0.4, 0.68 - distance * 0.07)
                      : Math.max(0.38, 0.74 - distance * 0.08);

              return (
                <motion.button
                  key={`${line.time}-${idx}`}
                  ref={(el) => {
                    lineRefs.current[idx] = el;
                  }}
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => {
                    setUserScrolling(false);
                    onSeek(line.time);
                  }}
                  animate={{
                    opacity: targetOpacity,
                    scale: isActive ? 1.02 : 0.99,
                    y: isActive ? -1 : 0,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 30,
                  }}
                  className="group relative block w-full origin-left cursor-pointer rounded-2xl px-2 py-1 text-left transition-colors hover:bg-slate-900/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:hover:bg-white/6 dark:focus-visible:outline-white"
                  style={{
                    filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
                  }}
                  aria-current={isActive ? 'true' : undefined}
                >
                  {/* Base text + GPU-composited ink sweep overlay */}
                  <span className="relative block font-display text-[21px] font-semibold leading-[1.35] tracking-tight md:text-[25px]">
                    <span
                      className={
                        isActive
                          ? 'text-slate-900/35 dark:text-white/35'
                          : 'text-slate-900 dark:text-white'
                      }
                    >
                      {line.text}
                    </span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 text-slate-950 transition-[clip-path] duration-200 ease-linear dark:text-white"
                        style={{
                          clipPath: `inset(0 ${Math.max(0, 100 - progress * 100)}% 0 0)`,
                        }}
                      >
                        {line.text}
                      </span>
                    )}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {source && (
            <p className="mt-8 px-2 text-[12px] text-slate-500 dark:text-slate-400">{source}</p>
          )}
        </div>

        {/* Return to active lyric floating glass button */}
        <AnimatePresence>
          {userScrolling && activeIndex >= 0 && (
            <motion.button
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.92 }}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => setUserScrolling(false)}
              className="liquid-glass-strong absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-medium text-slate-900 dark:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Sync
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    );
  }

  if (plainLyrics) {
    return (
      <div
        data-testid="lyrics-scroll-container"
        className="clean-scroll h-full min-h-0 overflow-y-auto overscroll-contain px-2 pb-16 pt-2"
      >
        <div className="whitespace-pre-line font-display text-[18px] font-medium leading-relaxed text-slate-900 dark:text-slate-100 md:text-[20px]">
          {plainLyrics}
        </div>
        {source && (
          <p className="pt-6 text-[12px] text-slate-500 dark:text-slate-400">{source}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">
      <p>No lyrics available for this track yet.</p>
    </div>
  );
}
