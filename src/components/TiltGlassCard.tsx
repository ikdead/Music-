import React, { useRef, useState } from 'react';

interface TiltGlassCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
}

/**
 * Interactive 3D liquid-touched glass surface with gentle pointer-driven
 * rotateX/rotateY tilt and pure optical specular sheen (zero neon glow).
 */
export function TiltGlassCard({
  children,
  className = '',
  maxTilt = 5,
}: TiltGlassCardProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<React.CSSProperties>({
    transform: 'perspective(1200px) rotateX(0deg) rotateY(0deg)',
    transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
  });
  const [hovering, setHovering] = useState(false);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * maxTilt * 2;
    const rotX = (0.5 - py) * maxTilt * 2;
    el.style.setProperty('--mx', `${Math.round(px * 100)}%`);
    el.style.setProperty('--my', `${Math.round(py * 100)}%`);
    setStyle({
      transform: `perspective(1200px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(0)`,
      transition: 'transform 90ms ease-out',
    });
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    setHovering(true);
  };

  const handlePointerLeave = () => {
    setHovering(false);
    setStyle({
      transform: 'perspective(1200px) rotateX(0deg) rotateY(0deg) translateZ(0)',
      transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
    });
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      style={style}
      className={`preserve-3d relative overflow-hidden will-change-transform ${className}`}
    >
      <div
        aria-hidden="true"
        className={`tilt-sheen pointer-events-none absolute inset-0 z-10 rounded-[inherit] transition-opacity duration-300 ${
          hovering ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {children}
    </div>
  );
}
