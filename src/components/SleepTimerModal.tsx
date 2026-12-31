import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Moon, Check } from 'lucide-react';
import { formatSleepCountdown } from '../utils/lyraLogic';

interface SleepTimerModalProps {
  open: boolean;
  remainingMs: number;
  endOfTrack: boolean;
  onClose: () => void;
  onSetMinutes: (minutes: number) => void;
  onSetEndOfTrack: () => void;
  onCancel: () => void;
}

const PRESETS = [10, 15, 30, 45, 60];

export function SleepTimerModal({
  open,
  remainingMs,
  endOfTrack,
  onClose,
  onSetMinutes,
  onSetEndOfTrack,
  onCancel,
}: SleepTimerModalProps) {
  const [customMin, setCustomMin] = useState('25');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const active = remainingMs > 0 || endOfTrack;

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
            className="liquid-glass-strong w-full max-w-sm rounded-[28px] p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Sleep timer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Sleep timer
                </h3>
                <p className="mt-0.5 text-[12.5px] text-slate-600 dark:text-slate-400">
                  {endOfTrack
                    ? 'Will pause when the current track ends.'
                    : remainingMs > 0
                      ? `Pausing in ${formatSleepCountdown(remainingMs)}`
                      : 'Gently fades out before pausing playback.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close sleep timer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-1">
              {PRESETS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => {
                    onSetMinutes(min);
                    onClose();
                  }}
                  className="flex h-11 w-full items-center justify-between rounded-xl px-3.5 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <span className="flex items-center gap-2.5">
                    <Moon className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    {min} minutes
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onSetEndOfTrack();
                  onClose();
                }}
                className="flex h-11 w-full items-center justify-between rounded-xl px-3.5 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
              >
                <span>End of current track</span>
                {endOfTrack && <Check className="h-4 w-4" />}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number.parseInt(customMin, 10);
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 240) {
                  onSetMinutes(parsed);
                  onClose();
                }
              }}
              className="mt-3 flex gap-2 border-t border-slate-900/8 pt-3 dark:border-white/10"
            >
              <input
                type="number"
                min={1}
                max={240}
                value={customMin}
                onChange={(e) => setCustomMin(e.target.value)}
                aria-label="Custom minutes"
                className="liquid-glass-subtle w-24 rounded-xl px-3 py-2 text-sm tabular-nums text-slate-900 focus:outline-none dark:text-white"
              />
              <button
                type="submit"
                className="h-10 flex-1 rounded-xl bg-slate-900 px-3 text-[13px] font-medium text-white dark:bg-white dark:text-slate-950"
              >
                Start custom timer
              </button>
            </form>

            {active && (
              <button
                type="button"
                onClick={() => {
                  onCancel();
                  onClose();
                }}
                className="mt-2 h-10 w-full rounded-xl text-[13px] font-medium text-rose-700 hover:bg-rose-500/10 dark:text-rose-400"
              >
                Turn off sleep timer
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
