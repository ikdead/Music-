import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BarChart3,
  Clock,
  Disc3,
  Heart,
  Users,
  Share2,
  SunMedium,
  Moon,
  Sunrise,
  Sunset,
} from 'lucide-react';
import type { PlayEvent } from '../types/music';
import { buildInsightShareUrl, computeInsights } from '../utils/lyraLogic';
import {
  LIQUID_EASE,
  TAB_VIEW_MOTION,
  STAGGER_GRID,
  STAGGER_ITEM,
} from '../utils/motionPresets';

interface InsightsViewProps {
  playHistory: PlayEvent[];
  likedCount: number;
  onShareUrl: (url: string, label: string) => void;
}

const BUCKET_ICONS = [Moon, Sunrise, SunMedium, Sunset];

function AnimatedCounter({
  value,
  reducedMotion,
  delayMs = 0,
}: {
  value: number;
  reducedMotion: boolean;
  delayMs?: number;
}) {
  const [displayValue, setDisplayValue] = useState(reducedMotion ? value : 0);
  const previousRef = useRef(reducedMotion ? value : 0);

  useEffect(() => {
    if (reducedMotion || value === previousRef.current) {
      previousRef.current = value;
      setDisplayValue(value);
      return;
    }

    const from = previousRef.current;
    const duration = 680;
    let rafId = 0;
    let timeoutId = 0;

    timeoutId = window.setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        // Smooth ease-out cubic matching Lyra's optical liquid settle
        const eased = 1 - Math.pow(1 - progress, 3);
        const next = Math.round(from + (value - from) * eased);
        setDisplayValue(next);
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          previousRef.current = value;
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, reducedMotion, delayMs]);

  return <span>{displayValue}</span>;
}

/**
 * Animated editorial Insights view using crisp Lucide vector symbols only — zero emoji.
 * All motion uses GPU-composited transform/opacity curves and honors prefers-reduced-motion.
 */
export function InsightsView({ playHistory, likedCount, onShareUrl }: InsightsViewProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [activeBucketIdx, setActiveBucketIdx] = useState<number | null>(null);
  const [sharePulse, setSharePulse] = useState(false);

  const stats = computeInsights(playHistory, likedCount);
  const maxArtistCount = Math.max(1, ...stats.topArtists.map((a) => a.count));
  const maxBucket = Math.max(1, ...stats.buckets.map((b) => b.count));

  const handleShare = () => {
    const url = buildInsightShareUrl(
      {
        totalMinutes: stats.totalMinutes,
        totalPlays: stats.totalPlays,
        likedCount: stats.likedCount,
        topArtists: stats.topArtists,
        topTracks: stats.topTracks,
        peakLabel: stats.peakLabel,
      },
      window.location.origin
    );
    setSharePulse(true);
    window.setTimeout(() => setSharePulse(false), 450);
    onShareUrl(url, 'Listening insight link');
  };

  const sectionMotion = shouldReduceMotion
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : TAB_VIEW_MOTION;

  const cardEnter = (delay: number) =>
    shouldReduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 20, scale: 0.985 },
          animate: { opacity: 1, y: 0, scale: 1 },
          transition: { duration: 0.44, delay, ease: LIQUID_EASE },
        };

  return (
    <motion.section
      key="insights"
      {...sectionMotion}
      className="space-y-6"
    >
      {/* Header */}
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: LIQUID_EASE }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <p className="text-[12.5px] font-medium text-slate-500 dark:text-slate-400">
            Personal listening summary
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Insights
          </h1>
        </div>
        <motion.button
          whileHover={shouldReduceMotion ? undefined : { y: -2, scale: 1.02 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
          animate={sharePulse && !shouldReduceMotion ? { scale: [1, 1.06, 1] } : undefined}
          transition={{ duration: 0.28, ease: LIQUID_EASE }}
          type="button"
          onClick={handleShare}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-[13px] font-medium text-white shadow-sm whitespace-nowrap shrink-0 transition-shadow hover:shadow-md dark:bg-white dark:text-slate-950"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Share insight link
        </motion.button>
      </motion.div>

      {/* Key Stats Strip with count-up numbers & staggered glass lift */}
      <motion.div
        variants={shouldReduceMotion ? undefined : STAGGER_GRID}
        initial={shouldReduceMotion ? false : 'hidden'}
        animate={shouldReduceMotion ? undefined : 'show'}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {[
          { label: 'Minutes listened', value: stats.totalMinutes, icon: Clock },
          { label: 'Total plays', value: stats.totalPlays, icon: Disc3 },
          { label: 'Liked songs', value: stats.likedCount, icon: Heart },
          { label: 'Artists explored', value: stats.uniqueArtists, icon: Users },
        ].map((metric, idx) => (
          <motion.div
            key={metric.label}
            variants={shouldReduceMotion ? undefined : STAGGER_ITEM}
            whileHover={shouldReduceMotion ? undefined : { y: -3, scale: 1.012 }}
            transition={{ duration: 0.24, ease: LIQUID_EASE }}
            className="group liquid-glass-3d rounded-[24px] p-4 sm:p-5 will-change-transform"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900/[0.05] text-slate-600 transition-transform duration-300 group-hover:scale-110 dark:bg-white/[0.08] dark:text-slate-300">
              <metric.icon
                className={`h-4 w-4 ${
                  metric.icon === Disc3 && stats.totalPlays > 0 && !shouldReduceMotion
                    ? 'transition-transform duration-700 group-hover:rotate-180'
                    : ''
                }`}
                aria-hidden="true"
              />
            </div>
            <div className="mt-3 font-display text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              <AnimatedCounter
                value={metric.value}
                reducedMotion={shouldReduceMotion}
                delayMs={90 + idx * 65}
              />
            </div>
            <div className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">
              {metric.label}
            </div>
          </motion.div>
        ))}
      </motion.div>

      {/* Main Analytics Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Listening Rhythm with rising bar springs */}
        <motion.div
          {...cardEnter(0.14)}
          className="liquid-glass-3d rounded-[26px] p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Listening rhythm
              </h2>
            </div>
            {stats.totalPlays > 0 && (
              <span className="text-[11.5px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {activeBucketIdx !== null
                  ? `${Math.round((stats.buckets[activeBucketIdx].count / stats.totalPlays) * 100)}% of plays`
                  : stats.peakLabel}
              </span>
            )}
          </div>
          <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">
            Peak window: {stats.peakLabel}
          </p>

          <div className="mt-6 grid grid-cols-4 items-end gap-3">
            {stats.buckets.map((bucket, idx) => {
              const Icon = BUCKET_ICONS[idx] || Clock;
              const isPeak = stats.totalPlays > 0 && bucket.label === stats.peakLabel;
              const isActive = activeBucketIdx === idx;
              const ratio = stats.totalPlays > 0 ? Math.max(0.1, bucket.count / maxBucket) : 0.1;

              return (
                <button
                  key={bucket.label}
                  type="button"
                  onMouseEnter={() => setActiveBucketIdx(idx)}
                  onMouseLeave={() => setActiveBucketIdx(null)}
                  onFocus={() => setActiveBucketIdx(idx)}
                  onBlur={() => setActiveBucketIdx(null)}
                  aria-label={`${bucket.label}: ${bucket.count} ${bucket.count === 1 ? 'play' : 'plays'}`}
                  className="group flex flex-col items-center gap-2 rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 dark:focus-visible:ring-white/40"
                >
                  <div className="flex h-32 w-full items-end justify-center overflow-hidden rounded-2xl bg-slate-900/[0.05] p-1.5 transition-colors duration-200 group-hover:bg-slate-900/[0.08] dark:bg-white/[0.06] dark:group-hover:bg-white/[0.1]">
                    <motion.div
                      initial={shouldReduceMotion ? { height: `${Math.round(ratio * 100)}%` } : { height: '0%' }}
                      animate={{
                        height: `${Math.round(ratio * 100)}%`,
                        opacity: activeBucketIdx !== null && !isActive ? 0.45 : isPeak ? 1 : 0.78,
                      }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : {
                              height: {
                                duration: 0.72,
                                delay: 0.24 + idx * 0.085,
                                ease: LIQUID_EASE,
                              },
                              opacity: { duration: 0.2 },
                            }
                      }
                      className={`w-full rounded-xl will-change-[height,opacity] ${
                        isPeak
                          ? 'bg-slate-900 dark:bg-white'
                          : 'bg-slate-700/80 dark:bg-white/75'
                      }`}
                    />
                  </div>
                  <div className="relative flex items-center justify-center">
                    {isPeak && !shouldReduceMotion && (
                      <motion.span
                        aria-hidden="true"
                        animate={{ scale: [1, 1.55, 1], opacity: [0.35, 0, 0.35] }}
                        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                        className="absolute h-5 w-5 rounded-full border border-slate-900/25 dark:border-white/30"
                      />
                    )}
                    <Icon
                      className={`h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-115 ${
                        isPeak
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {bucket.label}
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                    <AnimatedCounter
                      value={bucket.count}
                      reducedMotion={shouldReduceMotion}
                      delayMs={260 + idx * 70}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Top Artists with horizontal liquid fill animation */}
        <motion.div
          {...cardEnter(0.2)}
          className="liquid-glass-3d rounded-[26px] p-5 lg:col-span-7"
        >
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Top artists
            </h2>
          </div>

          {stats.topArtists.length === 0 ? (
            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25, duration: 0.35 }}
              className="py-12 text-center text-[13.5px] text-slate-500 dark:text-slate-400"
            >
              Start playing songs to build your listening profile.
            </motion.p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {stats.topArtists.map((artist, idx) => {
                const ratio = Math.max(0.08, artist.count / maxArtistCount);
                return (
                  <motion.div
                    key={artist.name}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={shouldReduceMotion ? undefined : { x: 4 }}
                    transition={{
                      opacity: { duration: 0.32, delay: 0.24 + idx * 0.06, ease: LIQUID_EASE },
                      y: { duration: 0.32, delay: 0.24 + idx * 0.06, ease: LIQUID_EASE },
                      x: { duration: 0.2, ease: LIQUID_EASE },
                    }}
                    className="group"
                  >
                    <div className="flex items-center justify-between gap-2 text-[13.5px]">
                      <span className="truncate font-medium text-slate-900 dark:text-white">
                        <span className="mr-2 inline-block w-4 text-[12px] font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {artist.name}
                      </span>
                      <span className="shrink-0 text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
                        {artist.count} {artist.count === 1 ? 'play' : 'plays'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-900/[0.08] dark:bg-white/[0.1]">
                      <motion.div
                        initial={shouldReduceMotion ? { width: `${Math.round(ratio * 100)}%` } : { width: '0%' }}
                        animate={{ width: `${Math.round(ratio * 100)}%` }}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : {
                                duration: 0.72,
                                delay: 0.3 + idx * 0.07,
                                ease: LIQUID_EASE,
                              }
                        }
                        className="h-full rounded-full bg-slate-900 transition-opacity duration-200 group-hover:opacity-85 will-change-[width] dark:bg-white"
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </motion.div>
      </div>

      {/* Most Played Tracks with staggered row entrance */}
      {stats.topTracks.length > 0 && (
        <motion.div
          {...cardEnter(0.28)}
          className="liquid-glass-3d rounded-[26px] p-5"
        >
          <div className="mb-3 flex items-center gap-2">
            <Disc3 className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Most played
            </h2>
          </div>
          <div className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.08]">
            {stats.topTracks.map((track, idx) => (
              <motion.div
                key={`${track.title}-${track.artist}`}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={shouldReduceMotion ? undefined : { x: 4 }}
                transition={{
                  opacity: { duration: 0.32, delay: 0.32 + idx * 0.055, ease: LIQUID_EASE },
                  y: { duration: 0.32, delay: 0.32 + idx * 0.055, ease: LIQUID_EASE },
                  x: { duration: 0.2, ease: LIQUID_EASE },
                }}
                className="flex items-center justify-between gap-3 rounded-xl px-1.5 py-2.5 transition-colors hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-5 shrink-0 text-center text-[12px] font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium text-slate-900 dark:text-white">
                      {track.title}
                    </div>
                    <div className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                      {track.artist}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-[12.5px] font-medium tabular-nums text-slate-600 dark:text-slate-400">
                  {track.count} {track.count === 1 ? 'play' : 'plays'}
                </span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}
    </motion.section>
  );
}
