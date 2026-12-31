import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import type { NavTab } from '../types/music';
import { LiquidSurface } from './LiquidSurface';

export interface MobileNavItem {
  id: NavTab;
  label: string;
  icon: LucideIcon;
}

interface MobileLiquidNavProps {
  items: MobileNavItem[];
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

/**
 * Floating mobile liquid-glass capsule navigation dock with:
 * - Press-and-drag thumb scrubbing across tabs
 * - Fluid morphing glass lens with elastic spring snap
 * - Tactile water-ripple feedback and icon pop motion
 * - Zero neon glow (pure optical refraction & hairline bevels)
 */
export function MobileLiquidNav({ items, activeTab, onSelect }: MobileLiquidNavProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const pointerDownRef = useRef(false);
  const startXRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeTab)
  );
  const visualIndex = dragIndex !== null ? dragIndex : activeIndex;
  const count = items.length;

  const getIndexFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el || count <= 0) return activeIndex;
    const rect = el.getBoundingClientRect();
    const rel = Math.max(0, Math.min(rect.width - 1, clientX - rect.left));
    return Math.max(0, Math.min(count - 1, Math.floor((rel / rect.width) * count)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDownRef.current = true;
    startXRef.current = e.clientX;
    activePointerIdRef.current = e.pointerId;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current || activePointerIdRef.current !== e.pointerId) return;
    const dist = Math.abs(e.clientX - startXRef.current);
    if (!isDragging && dist > 8) {
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture issues on synthetic pointers
      }
    }
    if (isDragging || dist > 8) {
      const hovered = getIndexFromClientX(e.clientX);
      if (hovered !== dragIndex) {
        setDragIndex(hovered);
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current || activePointerIdRef.current !== e.pointerId) return;
    const wasDragging = isDragging;
    const targetIdx = dragIndex !== null ? dragIndex : getIndexFromClientX(e.clientX);
    pointerDownRef.current = false;
    activePointerIdRef.current = null;
    setIsDragging(false);
    setDragIndex(null);

    if (wasDragging && items[targetIdx] && items[targetIdx].id !== activeTab) {
      onSelect(items[targetIdx].id);
    }
  };

  return (
    <motion.nav
      initial={{ y: 42, opacity: 0, scale: 0.94 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.9 }}
      className="fixed bottom-3 left-2.5 right-2.5 z-30 mx-auto max-w-[376px] select-none touch-none md:hidden"
      aria-label="Mobile navigation"
    >
      <LiquidSurface className="liquid-glass-strong rounded-full p-1.5 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.18)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.55)]">
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          className="relative grid h-[48px] items-center"
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        >
          {/* Floating morphing liquid glass lens indicator */}
          <motion.div
            aria-hidden="true"
            animate={{
              x: `${visualIndex * 100}%`,
              scaleX: isDragging ? 1.08 : 1,
              scaleY: isDragging ? 1.06 : 1,
            }}
            transition={{
              type: 'spring',
              stiffness: isDragging ? 520 : 390,
              damping: isDragging ? 30 : 26,
              mass: 0.85,
            }}
            className="pointer-events-none absolute inset-y-0 left-0 z-0 rounded-full border border-white/85 bg-white/80 shadow-[0_4px_14px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,1)] dark:border-white/22 dark:bg-white/14 dark:shadow-[0_4px_16px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.22)]"
            style={{ width: `${100 / count}%` }}
          />

          {items.map((item, idx) => {
            const isActive = visualIndex === idx;
            const isRouteCurrent = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                onClick={() => onSelect(item.id)}
                aria-current={isRouteCurrent ? 'page' : undefined}
                className={`relative z-10 flex h-full flex-col items-center justify-center gap-0.5 overflow-hidden rounded-full px-0.5 text-[10px] font-medium tracking-tight transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white ${
                  isActive
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <motion.span
                  animate={{
                    scale: isActive ? (isDragging ? 1.16 : 1.1) : 1,
                    y: isActive ? -1 : 0,
                  }}
                  transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                  className="flex items-center justify-center"
                >
                  <item.icon
                    className={`h-[18px] w-[18px] ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                    aria-hidden="true"
                  />
                </motion.span>
                <motion.span
                  animate={{
                    opacity: isActive ? 1 : 0.78,
                    y: isActive ? -0.5 : 0,
                  }}
                  transition={{ duration: 0.18 }}
                  className="max-w-full truncate px-0.5 leading-none"
                >
                  {item.label}
                </motion.span>
              </motion.button>
            );
          })}
        </div>
      </LiquidSurface>
    </motion.nav>
  );
}
