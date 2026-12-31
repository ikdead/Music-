import { useState } from 'react';
import { motion } from 'framer-motion';
import type { User } from 'firebase/auth';
import {
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Heart,
  Download,
  ListMusic,
  Play,
  CheckCircle2,
  CloudOff,
  Loader2,
  BarChart3,
  Mail,
} from 'lucide-react';
import { LiquidSurface } from './LiquidSurface';
import { TAB_VIEW_MOTION, STAGGER_GRID, STAGGER_ITEM } from '../utils/motionPresets';

interface ProfileViewProps {
  title?: string;
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: number | null;
  backendHealth: 'connected' | 'offline' | 'restricted' | 'checking';
  counts: {
    liked: number;
    saved: number;
    playlists: number;
    blocked: number;
    history: number;
  };
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onOpenInsights: () => void;
}

export function ProfileView({
  title = 'Profile',
  user,
  authReady,
  authBusy,
  authError,
  syncStatus,
  lastSyncedAt,
  backendHealth,
  counts,
  onSignIn,
  onSignOut,
  onSyncNow,
  onOpenInsights,
}: ProfileViewProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const displayName = user?.displayName?.trim() || user?.email?.split('@')[0] || 'Google User';
  const email = user?.email || '';
  const photoUrl = user?.photoURL && !avatarFailed ? user.photoURL : null;
  const backendOnline = backendHealth === 'connected' || backendHealth === 'restricted';

  return (
    <motion.section
      key="profile"
      {...TAB_VIEW_MOTION}
      className="mx-auto max-w-2xl space-y-6"
    >
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Your Google account and synced listening library
        </p>
      </div>

      {/* Pure Profile Card — Gmail Name + Gmail Photo */}
      <LiquidSurface className="liquid-glass-3d rounded-[30px] p-6 sm:p-8">
        {!authReady ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Checking account...
          </div>
        ) : user ? (
          <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-20 w-20 shrink-0 rounded-full object-cover shadow-md ring-2 ring-white/80 dark:ring-white/20"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-slate-900 font-display text-2xl font-semibold text-white shadow-md dark:bg-white dark:text-slate-950">
                  {displayName.slice(0, 1).toUpperCase()}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex items-center justify-center gap-1.5 sm:justify-start">
                  <h2 className="truncate font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {displayName}
                  </h2>
                  {user.emailVerified && (
                    <ShieldCheck
                      className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-label="Verified Google account"
                    />
                  )}
                </div>
                {email && (
                  <p className="flex items-center justify-center gap-1.5 truncate text-[14px] text-slate-600 dark:text-slate-300 sm:justify-start">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{email}</span>
                  </p>
                )}
                <p className="text-[12.5px] font-medium text-slate-500 dark:text-slate-400">
                  {syncStatus === 'syncing'
                    ? 'Syncing your library...'
                    : syncStatus === 'error'
                      ? 'Could not sync right now — local copy is safe'
                      : lastSyncedAt
                        ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : backendOnline
                          ? 'Signed in with Google'
                          : 'Offline mode'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 sm:flex-col sm:items-stretch">
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncStatus === 'syncing'}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-slate-900 px-5 text-[13px] font-medium text-white whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-60 dark:bg-white dark:text-slate-950"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                {syncStatus === 'syncing' ? 'Syncing...' : 'Sync now'}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                disabled={authBusy}
                className="liquid-glass-subtle inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-[13px] font-medium text-slate-800 whitespace-nowrap transition-colors hover:bg-white/70 disabled:opacity-60 dark:text-slate-100 dark:hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5 py-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-900/6 text-slate-700 dark:bg-white/10 dark:text-slate-200">
              <LogIn className="h-7 w-7" aria-hidden="true" />
            </div>
            <div className="max-w-sm space-y-1.5">
              <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                Sign in with Google
              </h2>
              <p className="text-[14px] leading-relaxed text-slate-600 dark:text-slate-400">
                View your Google profile name and picture and keep your liked songs, saved tracks, and playlists synced.
              </p>
            </div>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex h-12 items-center gap-2.5 rounded-full bg-slate-900 px-6 text-[14px] font-medium text-white shadow-sm transition-transform hover:scale-[1.02] disabled:opacity-60 dark:bg-white dark:text-slate-950"
            >
              {authBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              Continue with Google
            </motion.button>
          </div>
        )}

        {user && lastSyncedAt && syncStatus !== 'error' && (
          <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-900/8 pt-4 text-[12px] text-emerald-700 dark:border-white/10 dark:text-emerald-400 sm:justify-start">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Connected to your Google account
          </div>
        )}
        {user && syncStatus === 'error' && (
          <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-900/8 pt-4 text-[12px] text-rose-700 dark:border-white/10 dark:text-rose-400 sm:justify-start">
            <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
            Sync paused temporarily — your music library is safe on this device
          </div>
        )}
        {authError && (
          <p className="mt-4 rounded-2xl bg-rose-500/10 px-4 py-2.5 text-center text-[13px] text-rose-700 dark:text-rose-300">
            {authError}
          </p>
        )}
      </LiquidSurface>

      {/* Compact Profile Stats */}
      <motion.div
        variants={STAGGER_GRID}
        initial="hidden"
        animate="show"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        {[
          { label: 'Liked', value: counts.liked, icon: Heart },
          { label: 'Saved', value: counts.saved, icon: Download },
          { label: 'Playlists', value: counts.playlists, icon: ListMusic },
          { label: 'Plays', value: counts.history, icon: Play },
        ].map((stat) => (
          <motion.div
            key={stat.label}
            variants={STAGGER_ITEM}
            className="liquid-glass rounded-[22px] p-4"
          >
            <stat.icon className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <div className="mt-2 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {stat.value}
            </div>
            <div className="text-[12px] text-slate-600 dark:text-slate-400">{stat.label}</div>
          </motion.div>
        ))}
      </motion.div>

      {/* Direct shortcut to Listening Insights */}
      <div className="liquid-glass flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-5">
        <div className="flex items-center gap-3">
          <div className="liquid-glass-subtle flex h-10 w-10 items-center justify-center rounded-xl text-slate-800 dark:text-slate-200">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[14px] font-semibold text-slate-900 dark:text-white">
              Listening insights
            </div>
            <div className="text-[12.5px] tabular-nums text-slate-600 dark:text-slate-400">
              {counts.history} {counts.history === 1 ? 'play' : 'plays'} recorded
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenInsights}
          className="liquid-glass-subtle h-10 rounded-full px-4 text-[13px] font-medium text-slate-900 whitespace-nowrap transition-colors hover:bg-white/70 dark:text-white dark:hover:bg-white/10"
        >
          View insights
        </button>
      </div>
    </motion.section>
  );
}

