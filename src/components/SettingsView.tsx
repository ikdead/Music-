import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FolderDown,
  Globe,
  Moon,
  Ban,
  MoreVertical,
  Download,
  Upload,
  Sliders,
  Trash2,
  ExternalLink,
  Check,
  Music2,
} from 'lucide-react';
import type { AppLanguage, AppSettings, AudioQuality, MusicTrack } from '../types/music';
import { LANGUAGE_OPTIONS } from '../i18n/translations';
import { formatSleepCountdown } from '../utils/lyraLogic';
import {
  getConnectedFolderName,
  pickLyraMusicFolder,
  supportsDirectoryPicker,
} from '../utils/localStorageFolder';
import { SmartArtwork } from './SmartArtwork';

interface SettingsViewProps {
  settings: AppSettings;
  blockedTracks: MusicTrack[];
  savedCount: number;
  sleepRemainingMs: number;
  sleepEndOfTrack: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenEffects: () => void;
  onOpenSleepTimer: () => void;
  onOpenBlockedTrackMenu: (track: MusicTrack) => void;
  onExportBackup: () => void;
  onImportBackupFile: (file: File) => void;
  onImportLocalAudioFiles: (files: FileList) => void;
  onClearRecentHistory: () => void;
  onShowToast: (msg: string) => void;
  embedded?: boolean;
}

const GITHUB_PROFILE_URL = 'https://github.com/shnwazdev';
const GITHUB_AVATAR_URL = 'https://avatars.githubusercontent.com/shnwazdev';

export function SettingsView({
  settings,
  blockedTracks,
  savedCount,
  sleepRemainingMs,
  sleepEndOfTrack,
  onUpdateSettings,
  onOpenEffects,
  onOpenSleepTimer,
  onOpenBlockedTrackMenu,
  onExportBackup,
  onImportBackupFile,
  onImportLocalAudioFiles,
  onClearRecentHistory,
  onShowToast,
  embedded = false,
}: SettingsViewProps) {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const localAudioInputRef = useRef<HTMLInputElement | null>(null);
  const [folderName, setFolderName] = useState<string | null>(() => getConnectedFolderName());
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleConnectFolder = async () => {
    const res = await pickLyraMusicFolder();
    if (res.ok && res.folderName) setFolderName(res.folderName);
    onShowToast(res.message);
  };

  const content = (
    <div className={embedded ? 'space-y-5' : 'space-y-6'}>
      {!embedded && (
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Storage, playback quality, sleep timer, language, blocked songs, and backup recovery.
          </p>
        </div>
      )}

      {/* Storage & LyraMusic Local Folder */}
      <div className="liquid-glass rounded-[26px] p-5">
        <div className="flex items-center gap-2">
          <FolderDown className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Storage & LyraMusic folder
          </h2>
        </div>

        <div className="mt-4 flex items-center justify-between gap-4 border-b border-slate-900/8 pb-4 dark:border-white/10">
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-slate-900 dark:text-white">
              Save songs to LyraMusic
            </div>
            <div className="mt-0.5 text-[12.5px] text-slate-600 dark:text-slate-400">
              {settings.saveToLyraMusicFolder
                ? `Enabled · ${savedCount} saved · Folder: ${folderName || 'LyraMusic'}`
                : 'Off · Saving stores inside Lyra library only'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.saveToLyraMusicFolder}
            aria-label="Toggle save to LyraMusic folder"
            onClick={() =>
              onUpdateSettings({ saveToLyraMusicFolder: !settings.saveToLyraMusicFolder })
            }
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              settings.saveToLyraMusicFolder
                ? 'bg-slate-900 dark:bg-white'
                : 'bg-slate-900/18 dark:bg-white/20'
            }`}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full transition-transform ${
                settings.saveToLyraMusicFolder
                  ? 'left-6 bg-white dark:bg-slate-950'
                  : 'left-1 bg-white dark:bg-slate-200'
              }`}
            />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleConnectFolder}
            className="liquid-glass-subtle inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-medium text-slate-900 hover:bg-white/65 dark:text-white dark:hover:bg-white/10"
          >
            <FolderDown className="h-4 w-4" aria-hidden="true" />
            {supportsDirectoryPicker()
              ? folderName
                ? `Connected: ${folderName}`
                : 'Connect LyraMusic folder'
              : 'LyraMusic library info'}
          </button>

          <input
            ref={localAudioInputRef}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                onImportLocalAudioFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => localAudioInputRef.current?.click()}
            className="liquid-glass-subtle inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-medium text-slate-900 hover:bg-white/65 dark:text-white dark:hover:bg-white/10"
          >
            <Music2 className="h-4 w-4" aria-hidden="true" />
            Open local audio files (8D/3D)
          </button>
        </div>
      </div>

      {/* Playback, Quality & Sleep Timer */}
      <div className="liquid-glass rounded-[26px] p-5">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Playback & sound
          </h2>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-medium text-slate-900 dark:text-white">
                Streaming quality
              </div>
              <div className="text-[12.5px] text-slate-600 dark:text-slate-400">
                Prefers cleaner high-bitrate audio streams when available.
              </div>
            </div>
            <div className="liquid-glass-subtle inline-flex rounded-full p-1">
              {(['high', 'standard', 'auto'] as AudioQuality[]).map((q) => {
                const active = settings.audioQuality === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdateSettings({ audioQuality: q })}
                    className={`h-8 rounded-full px-3.5 text-[12.5px] font-medium capitalize transition-colors ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {q}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/8 pt-4 dark:border-white/10">
            <div>
              <div className="text-[14px] font-medium text-slate-900 dark:text-white">
                Audio effects (8D / 3D)
              </div>
              <div className="text-[12.5px] text-slate-600 dark:text-slate-400">
                Current preset: {settings.audioEffect === 'off' ? 'Studio clean' : settings.audioEffect.toUpperCase()}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenEffects}
              className="liquid-glass-subtle h-10 rounded-xl px-4 text-[13px] font-medium text-slate-900 hover:bg-white/65 dark:text-white dark:hover:bg-white/10"
            >
              Configure
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/8 pt-4 dark:border-white/10">
            <div>
              <div className="flex items-center gap-1.5 text-[14px] font-medium text-slate-900 dark:text-white">
                <Moon className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                Sleep timer
              </div>
              <div className="text-[12.5px] text-slate-600 dark:text-slate-400">
                {sleepEndOfTrack
                  ? 'Active · Pausing at end of track'
                  : sleepRemainingMs > 0
                    ? `Active · ${formatSleepCountdown(sleepRemainingMs)} remaining`
                    : 'Off'}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSleepTimer}
              className="liquid-glass-subtle h-10 rounded-xl px-4 text-[13px] font-medium text-slate-900 hover:bg-white/65 dark:text-white dark:hover:bg-white/10"
            >
              {sleepRemainingMs > 0 || sleepEndOfTrack ? 'Manage' : 'Set timer'}
            </button>
          </div>
        </div>
      </div>

      {/* Language — Real Native Language Names, No Symbols/Mojibake */}
      <div className="liquid-glass rounded-[26px] p-5">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Language
          </h2>
        </div>
        <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">
          Choose your display language cleanly by its real name.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {LANGUAGE_OPTIONS.map((lang) => {
            const active = settings.language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => onUpdateSettings({ language: lang.code as AppLanguage })}
                className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
                    : 'border-slate-900/8 bg-white/40 text-slate-900 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium">{lang.nativeName}</div>
                  <div
                    className={`truncate text-[11px] ${
                      active ? 'text-white/75 dark:text-slate-700' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {lang.englishName}
                  </div>
                </div>
                {active && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Blocked Songs — 3-dot opens ONLY "Unblock song" */}
      <div className="liquid-glass rounded-[26px] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Blocked songs
            </h2>
          </div>
          <span className="text-[12.5px] tabular-nums text-slate-500 dark:text-slate-400">
            {blockedTracks.length}
          </span>
        </div>
        <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">
          Blocked songs stay hidden from your Discover feed, Quick picks, and Search results.
        </p>

        {blockedTracks.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-slate-500 dark:text-slate-400">
            No blocked songs. Tap the 3-dot menu on any track to block it.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-900/6 dark:divide-white/8">
            {blockedTracks.map((track) => (
              <div key={track.id} className="flex items-center gap-3 py-2.5">
                <SmartArtwork
                  src={track.thumbnail}
                  fallbackSrc={track.thumbnailFallback}
                  seed={track.id}
                  alt={track.title}
                  rounded="rounded-xl"
                  className="h-11 w-11 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-medium text-slate-900 dark:text-white">
                    {track.title}
                  </div>
                  <div className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                    {track.artist}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenBlockedTrackMenu(track)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                  aria-label={`Options for blocked song ${track.title}`}
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Backup & Recovery (includes playlist images & all library data) */}
      <div className="liquid-glass rounded-[26px] p-5">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Backup & recovery
        </h2>
        <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-400">
          Export your liked songs, saved tracks, playlists (with images), blocked list, listening history, and settings.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-[13px] font-medium text-white dark:bg-white dark:text-slate-950"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download recovery file
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportBackupFile(file);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="liquid-glass-subtle inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-medium text-slate-900 hover:bg-white/65 dark:text-white dark:hover:bg-white/10"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Restore recovery file
          </button>

          <button
            type="button"
            onClick={onClearRecentHistory}
            className="liquid-glass-subtle inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-medium text-slate-700 hover:bg-white/65 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear history
          </button>
        </div>
      </div>

      {/* About — Exact Requested Credit, GitHub Link & Profile Picture */}
      <div className="liquid-glass rounded-[26px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/icon.svg"
              alt="Lyra logo"
              className="h-14 w-14 shrink-0 rounded-2xl shadow-sm"
            />
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Lyra
              </h2>
              <p className="text-[13.5px] font-medium text-slate-700 dark:text-slate-200">
                Dev by - 𝐒𝚮𝚴𝐖𝚨𝚭
              </p>
            </div>
          </div>

          <a
            href={GITHUB_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-glass-subtle flex items-center gap-3 rounded-2xl px-3.5 py-2 transition-colors hover:bg-white/65 dark:hover:bg-white/10"
          >
            {!avatarFailed ? (
              <img
                src={GITHUB_AVATAR_URL}
                alt="shnwazdev GitHub avatar"
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-10 w-10 rounded-full object-cover ring-1 ring-slate-900/10 dark:ring-white/15"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-white dark:text-slate-950">
                SZ
              </div>
            )}
            <div className="min-w-0 text-left">
              <div className="text-[13px] font-semibold text-slate-900 dark:text-white">
                GitHub.com/shnwazdev
              </div>
              <div className="flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                <span>View profile</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </div>
            </div>
          </a>
        </div>
      </div>
    </div>
  );

  if (embedded) return content;

  return (
    <motion.section
      key="settings"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      {content}
    </motion.section>
  );
}
