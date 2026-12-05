import React from 'react';
import { Shield, Crown } from 'lucide-react';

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
      <img
        src="/assets/aistudio/image_057add12.png"
        alt="Logo oficial Desire Grand Prix"
        referrerPolicy="no-referrer"
        className={compact ? 'h-8 w-8 object-contain rounded' : 'h-11 w-11 object-contain rounded'}
      />
      <span className="font-display font-bold tracking-tight text-white whitespace-nowrap">
        Desire Grand Dungeon
      </span>
    </div>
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
