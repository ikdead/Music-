import React, { useRef, useState } from 'react';

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface LiquidSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

/**
 * Adds optical cursor-tracking specular refraction and concentric
 * liquid-touch water ripples on press — compositor-only, zero neon glow.
 */
export function LiquidSurface({
  children,
  className = '',
  disabled = false,
  onPointerMove,
  onPointerDown,
  ...rest
}: LiquidSurfaceProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const nextIdRef = useRef(1);
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!disabled && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      ref.current.style.setProperty('--lx', `${x}px`);
      ref.current.style.setProperty('--ly', `${y}px`);
    }
    onPointerMove?.(e);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!disabled && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 0.9;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const id = nextIdRef.current++;
      setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 660);
    }
    onPointerDown?.(e);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      className={`liquid-surface ${className}`}
      {...rest}
    >
      {children}
      <span className="pointer-events-none absolute inset-0 z-[2] overflow-hidden rounded-[inherit]" aria-hidden="true">
        {ripples.map((ripple) => (
          <span
            key={ripple.id}
            className="animate-liquid-ripple absolute rounded-full"
            style={{
              left: ripple.x,
              top: ripple.y,
              width: ripple.size,
              height: ripple.size,
              backgroundColor: 'var(--ripple-color)',
            }}
          />
        ))}
      </span>
    </div>
  );
}
