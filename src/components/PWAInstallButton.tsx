import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <motion.button
        whileTap={{ scale: 0.92 }}
        type="button"
        onClick={install}
        className="liquid-glass-subtle inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-slate-900 whitespace-nowrap transition-colors hover:bg-white/60 dark:text-white dark:hover:bg-white/10"
        aria-label="Install Clair app"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Install</span>
      </motion.button>
    );
  }

  if (isIOS) {
    return (
      <>
        <motion.button
          whileTap={{ scale: 0.92 }}
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="liquid-glass-subtle inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-slate-900 whitespace-nowrap transition-colors hover:bg-white/60 dark:text-white dark:hover:bg-white/10"
          aria-label="Add Clair to Home Screen"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Install</span>
        </motion.button>

        <AnimatePresence>
          {showIOSGuide && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
              onClick={() => setShowIOSGuide(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Install Clair on iPhone or iPad"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                className="liquid-glass-strong w-full max-w-sm rounded-[26px] p-6 text-slate-900 dark:text-white"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-lg font-semibold tracking-tight">
                    Install Clair
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-900/8 dark:text-slate-300 dark:hover:bg-white/10"
                    aria-label="Close install instructions"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  For smoother background audio and lock-screen controls on iPhone or iPad:
                </p>
                <ol className="mt-3 space-y-2 text-sm text-slate-800 dark:text-slate-200">
                  <li>1. Tap the <strong>Share</strong> button in Safari.</li>
                  <li>2. Choose <strong>Add to Home Screen</strong>.</li>
                  <li>3. Open Clair from your Home Screen.</li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-5 h-10 w-full rounded-full bg-slate-900 text-[13px] font-medium text-white dark:bg-white dark:text-slate-950"
                >
                  Got it
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return null;
}
