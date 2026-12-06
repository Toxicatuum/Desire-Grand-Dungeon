import React from 'react';
import { Shield, Crown } from 'lucide-react';
import { getDriverVisualInfo, OFFICIAL_DGP_EMBLEM_URL } from '../rpg/driverAssets';
import type { DriverType } from '../rpg/types';

export function AvatarImage({
  src,
  alt,
  fallbackText,
  accentColor = '#D4AF37',
  className = 'w-12 h-12 rounded-xl',
}: {
  src?: string;
  alt: string;
  fallbackText: string;
  accentColor?: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    const initials = fallbackText
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
    return (
      <div
        className={`${className} flex items-center justify-center border border-white/15 bg-zinc-900 text-zinc-100 font-display font-bold select-none shrink-0`}
        style={{
          backgroundImage: `radial-gradient(circle at 30% 25%, ${accentColor}33, transparent 70%)`,
        }}
        aria-label={alt}
      >
        <span className="text-sm tracking-tight">{initials || 'DGP'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover border border-white/15 bg-zinc-900 shrink-0`}
    />
  );
}

export function DiamondStat({
  label,
  value,
  sublabel,
  highlight = false,
}: {
  label: string;
  value: number;
  sublabel?: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/10 last:border-b-0">
      <div>
        <div className="text-sm font-medium text-zinc-100">{label}</div>
        {sublabel && <div className="text-xs text-zinc-400">{sublabel}</div>}
      </div>
      <div className="flex items-center gap-2">
        <div
          className={`w-9 h-9 rotate-45 flex items-center justify-center border ${
            highlight
              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5C542]'
              : 'border-white/20 bg-zinc-900 text-white'
          }`}
        >
          <span className="-rotate-45 font-mono font-bold text-sm tabular-nums">{value}</span>
        </div>
      </div>
    </div>
  );
}

export function DgpCornerFrame({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative border border-[#D4AF37]/30 bg-[#111115] ${className}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-px -left-px w-3 h-3 border-t-2 border-l-2 border-[#D4AF37]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-px -right-px w-3 h-3 border-t-2 border-r-2 border-[#D4AF37]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px -left-px w-3 h-3 border-b-2 border-l-2 border-[#D4AF37]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px -right-px w-3 h-3 border-b-2 border-r-2 border-[#D4AF37]"
      />
      {children}
    </div>
  );
}

export function DgpBrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 shrink-0">
      <div
        className={`${
          compact ? 'h-8 w-8 p-1' : 'h-11 w-11 p-1.5'
        } rounded-full bg-black border border-[#D4AF37]/50 overflow-hidden flex items-center justify-center shrink-0`}
      >
        <img
          src={OFFICIAL_DGP_EMBLEM_URL}
          alt="Logo oficial Desire Grand Prix"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
      </div>
      <span className="font-display font-bold tracking-tight text-white whitespace-nowrap">
        Desire Grand Dungeon
      </span>
    </div>
  );
}

export function DriverArtwork({
  driver,
  isTransformed,
  customDriverImageUrl,
  accentColor = '#D4AF37',
}: {
  driver: DriverType | 'Sem Driver';
  isTransformed: boolean;
  customDriverImageUrl?: string;
  accentColor?: string;
}) {
  const [failed, setFailed] = React.useState(false);
  const info = getDriverVisualInfo(driver, isTransformed, customDriverImageUrl);

  React.useEffect(() => {
    setFailed(false);
  }, [info.src]);

  if (driver === 'Sem Driver') {
    return <span className="text-[11px] text-zinc-500">Sem Driver</span>;
  }

  if (info.src && !failed) {
    return (
      <img
        src={info.src}
        alt={info.label}
        onError={() => setFailed(true)}
        className="max-h-full max-w-full object-contain"
      />
    );
  }

  const isVision = driver === 'Vision Driver' || driver === 'Zillion Driver';
  const isLaser = driver === 'Laser Raise Riser' || driver === 'Laser Raise Driver';
  const coreFill = isTransformed
    ? isVision
      ? '#DC2626'
      : isLaser
        ? '#38BDF8'
        : accentColor || '#F5C542'
    : '#3F3F46';

  if (isLaser) {
    return (
      <svg viewBox="0 0 120 56" className="w-full h-full max-h-14" aria-label={info.label}>
        <polygon
          points="14,34 42,14 96,14 106,24 84,34 52,34 44,48 28,48 34,34"
          fill="#18181B"
          stroke={isTransformed ? '#38BDF8' : '#71717A'}
          strokeWidth="2"
        />
        <rect x="46" y="19" width="38" height="8" rx="3" fill={coreFill} opacity={isTransformed ? 0.9 : 0.4} />
        <circle cx="94" cy="21" r="4" fill="#E4E4E7" />
      </svg>
    );
  }

  if (isVision) {
    return (
      <svg viewBox="0 0 132 56" className="w-full h-full max-h-14" aria-label={info.label}>
        <rect x="8" y="21" width="116" height="14" rx="4" fill="#18181B" stroke="#52525B" strokeWidth="1.5" />
        <rect
          x="28"
          y="10"
          width="76"
          height="36"
          rx="8"
          fill="#09090B"
          stroke={driver === 'Zillion Driver' ? '#F5C542' : '#E4E4E7'}
          strokeWidth="2"
        />
        <rect
          x="36"
          y="17"
          width="60"
          height="22"
          rx="4"
          fill={coreFill}
          opacity={isTransformed ? 0.85 : 0.35}
        />
        <line x1="42" y1="28" x2="90" y2="28" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.7" />
      </svg>
    );
  }

  // Desire Driver / Custom Driver schematic
  return (
    <svg viewBox="0 0 132 56" className="w-full h-full max-h-14" aria-label={info.label}>
      <rect x="6" y="21" width="120" height="14" rx="4" fill="#18181B" stroke="#52525B" strokeWidth="1.5" />
      <polygon
        points="26,12 52,12 56,28 52,44 26,44 20,28"
        fill="#111115"
        stroke={isTransformed ? '#F5C542' : '#71717A'}
        strokeWidth="2"
      />
      <polygon
        points="80,12 106,12 112,28 106,44 80,44 76,28"
        fill="#111115"
        stroke={isTransformed ? '#F5C542' : '#71717A'}
        strokeWidth="2"
      />
      <circle cx="66" cy="28" r="13" fill="#09090B" stroke="#E4E4E7" strokeWidth="2" />
      <polygon points="66,18 75,23 75,33 66,38 57,33 57,23" fill={coreFill} />
    </svg>
  );
}

export function RoleTextLabel({ role }: { role: 'mestre' | 'admin' | 'jogador' }) {
  if (role === 'mestre') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F5C542]">
        <Crown className="w-3.5 h-3.5" aria-hidden="true" />
        Mestre
      </span>
    );
  }
  if (role === 'admin') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-300">
        <Shield className="w-3.5 h-3.5" aria-hidden="true" />
        Administrador
      </span>
    );
  }
  return <span className="text-xs font-medium text-zinc-300">Jogador</span>;
}
