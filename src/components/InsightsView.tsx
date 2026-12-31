import { motion } from 'framer-motion';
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
import { TAB_VIEW_MOTION, STAGGER_GRID, STAGGER_ITEM } from '../utils/motionPresets';

interface InsightsViewProps {
  playHistory: PlayEvent[];
  likedCount: number;
  onShareUrl: (url: string, label: string) => void;
}

const BUCKET_ICONS = [Moon, Sunrise, SunMedium, Sunset];

/**
 * Clean editorial Insights view using crisp Lucide vector symbols only — zero emoji.
 * Includes a shareable deep link (?insight=...) that opens directly inside Lyra.
 */
export function InsightsView({ playHistory, likedCount, onShareUrl }: InsightsViewProps) {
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
    onShareUrl(url, 'Listening insight link');
  };

  return (
    <motion.section
      key="insights"
      {...TAB_VIEW_MOTION}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[12.5px] font-medium text-slate-500 dark:text-slate-400">
            Personal listening summary
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Insights
          </h1>
        </div>
        <motion.button
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={handleShare}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-[13px] font-medium text-white whitespace-nowrap shrink-0 dark:bg-white dark:text-slate-950"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
          Share insight link
        </motion.button>
      </div>

      {/* Key Stats Strip */}
      <motion.div
        variants={STAGGER_GRID}
        initial="hidden"
        animate="show"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {[
          { label: 'Minutes listened', value: stats.totalMinutes, icon: Clock },
          { label: 'Total plays', value: stats.totalPlays, icon: Disc3 },
          { label: 'Liked songs', value: stats.likedCount, icon: Heart },
          { label: 'Artists explored', value: stats.uniqueArtists, icon: Users },
        ].map((metric) => (
          <motion.div
            key={metric.label}
            variants={STAGGER_ITEM}
            className="liquid-glass rounded-[24px] p-4 sm:p-5"
          >
            <metric.icon className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <div className="mt-3 font-display text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {metric.value}
            </div>
            <div className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">
              {metric.label}
            </div>
          </motion.div>
        ))}
      </motion.div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Listening Rhythm */}
        <div className="liquid-glass rounded-[26px] p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Listening rhythm
            </h2>
          </div>
          <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">
            Peak window: {stats.peakLabel}
          </p>

          <div className="mt-6 grid grid-cols-4 items-end gap-3">
            {stats.buckets.map((bucket, idx) => {
              const Icon = BUCKET_ICONS[idx] || Clock;
              const pct = stats.totalPlays > 0 ? Math.max(8, Math.round((bucket.count / maxBucket) * 100)) : 8;
              return (
                <div key={bucket.label} className="flex flex-col items-center gap-2">
                  <div className="flex h-28 w-full items-end justify-center rounded-2xl bg-slate-900/5 p-1.5 dark:bg-white/5">
                    <div
                      className="w-full rounded-xl bg-slate-900 transition-[height] duration-300 dark:bg-white"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <Icon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {bucket.label}
                  </span>
                  <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-500">
                    {bucket.count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Artists */}
        <div className="liquid-glass rounded-[26px] p-5 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Top artists
            </h2>
          </div>

          {stats.topArtists.length === 0 ? (
            <p className="py-10 text-center text-[13.5px] text-slate-500 dark:text-slate-400">
              Start playing songs to build your listening profile.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {stats.topArtists.map((artist, idx) => (
                <div key={artist.name}>
                  <div className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="truncate font-medium text-slate-900 dark:text-white">
                      {idx + 1}. {artist.name}
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
                      {artist.count} {artist.count === 1 ? 'play' : 'plays'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-900/8 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-slate-900 transition-[width] duration-300 dark:bg-white"
                      style={{ width: `${Math.max(8, Math.round((artist.count / maxArtistCount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Most Played Tracks */}
      {stats.topTracks.length > 0 && (
        <div className="liquid-glass rounded-[26px] p-5">
          <div className="mb-3 flex items-center gap-2">
            <Disc3 className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Most played
            </h2>
          </div>
          <div className="divide-y divide-slate-900/6 dark:divide-white/8">
            {stats.topTracks.map((t, idx) => (
              <div key={`${t.title}-${t.artist}`} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium text-slate-900 dark:text-white">
                    {idx + 1}. {t.title}
                  </div>
                  <div className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                    {t.artist}
                  </div>
                </div>
                <span className="shrink-0 text-[12.5px] font-medium tabular-nums text-slate-600 dark:text-slate-400">
                  {t.count} {t.count === 1 ? 'play' : 'plays'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.section>
  );
}
