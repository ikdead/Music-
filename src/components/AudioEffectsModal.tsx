import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Headphones, Disc3, Waves, Volume2, Mic2, Sliders } from 'lucide-react';
import type { AudioEffectPreset } from '../types/music';

interface AudioEffectsModalProps {
  open: boolean;
  preset: AudioEffectPreset;
  effectSpeed: number;
  playbackRate: number;
  isLocalFile: boolean;
  onClose: () => void;
  onSelectPreset: (preset: AudioEffectPreset) => void;
  onEffectSpeedChange: (speed: number) => void;
  onPlaybackRateChange: (rate: number) => void;
}

const PRESETS: Array<{
  id: AudioEffectPreset;
  label: string;
  desc: string;
  icon: typeof Headphones;
}> = [
  { id: 'off', label: 'Studio clean', desc: 'Original balanced output', icon: Sliders },
  { id: '8d', label: '8D Audio', desc: 'Smooth rotating stereo orbit', icon: Headphones },
  { id: '3d', label: '3D Spatial', desc: 'Wide depth with gentle room', icon: Waves },
  { id: 'bass', label: 'Bass warmth', desc: 'Low-end punch without mud', icon: Volume2 },
  { id: 'hall', label: 'Concert hall', desc: 'Airy spacious tail', icon: Disc3 },
  { id: 'vocal', label: 'Clear vocal', desc: 'Crisp speech and vocal lift', icon: Mic2 },
];

const RATE_OPTIONS = [0.85, 0.95, 1, 1.05, 1.15];

export function AudioEffectsModal({
  open,
  preset,
  effectSpeed,
  playbackRate,
  isLocalFile,
  onClose,
  onSelectPreset,
  onEffectSpeedChange,
  onPlaybackRateChange,
}: AudioEffectsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[74] flex items-end justify-center bg-slate-950/38 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong w-full max-w-md rounded-[28px] p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Audio effects"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Audio effects
                </h3>
                <p className="mt-0.5 text-[12.5px] text-slate-600 dark:text-slate-400">
                  {isLocalFile
                    ? 'Live Web Audio spatial processing active for this local track.'
                    : 'Playback speed applies live; full 8D/3D panning processes imported local audio files.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close audio effects"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {PRESETS.map((item) => {
                const active = preset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPreset(item.id)}
                    className={`flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
                        : 'border-slate-900/8 bg-white/40 text-slate-900 hover:bg-white/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                    <span className="font-display text-[13.5px] font-semibold">{item.label}</span>
                    <span
                      className={`text-[11.5px] leading-snug ${
                        active ? 'text-white/75 dark:text-slate-700' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.desc}
                    </span>
                  </button>
                );
              })}
            </div>

            {(preset === '8d' || preset === '3d') && (
              <div className="mt-4 border-t border-slate-900/8 pt-4 dark:border-white/10">
                <div className="flex items-center justify-between text-[13px] font-medium text-slate-800 dark:text-slate-200">
                  <span>Orbit speed</span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {effectSpeed.toFixed(1)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={effectSpeed}
                  onChange={(e) => onEffectSpeedChange(Number(e.target.value))}
                  aria-label="Spatial orbit speed"
                  className="liquid-range mt-2 w-full"
                />
              </div>
            )}

            <div className="mt-4 border-t border-slate-900/8 pt-4 dark:border-white/10">
              <div className="mb-2 flex items-center justify-between text-[13px] font-medium text-slate-800 dark:text-slate-200">
                <span>Pitch & tempo feel</span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {playbackRate.toFixed(2)}×
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RATE_OPTIONS.map((rate) => {
                  const active = Math.abs(playbackRate - rate) < 0.01;
                  return (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => onPlaybackRateChange(rate)}
                      className={`h-9 rounded-full px-3.5 text-[12.5px] font-medium tabular-nums transition-colors ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'liquid-glass-subtle text-slate-700 hover:bg-white/65 dark:text-slate-300 dark:hover:bg-white/10'
                      }`}
                    >
                      {rate === 1 ? 'Normal' : `${rate}×`}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
