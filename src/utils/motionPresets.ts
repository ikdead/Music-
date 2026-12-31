export const LIQUID_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const TAB_VIEW_MOTION = {
  initial: { opacity: 0, y: 20, scale: 0.985 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -12, scale: 0.99 },
  transition: { duration: 0.34, ease: LIQUID_EASE },
} as const;

export const PANEL_SWITCH_MOTION = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.22, ease: LIQUID_EASE },
} as const;

export const MEDIA_STAGE_MOTION = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.97 },
  transition: { duration: 0.26, ease: LIQUID_EASE },
} as const;

export const STAGGER_GRID = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.045, delayChildren: 0.04 },
  },
} as const;

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.3, ease: LIQUID_EASE },
  },
} as const;
