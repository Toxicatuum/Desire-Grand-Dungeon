import React from 'react';

export type SpiderKeyVariant =
  | 'dgp'
  | 'ficha_visor'
  | 'mensagens'
  | 'home'
  | 'configuracoes'
  | 'missoes'
  | 'inventario'
  | 'notificacoes'
  | 'classificacao'
  | 'dados'
  | 'calendario'
  | 'desejos'
  | 'perfil'
  | 'mestre';

interface SpiderPhoneKeyIconProps {
  variant: SpiderKeyVariant;
  className?: string;
}

/**
 * Custom beveled glass/acrylic SVG icon tiles modeled directly after the
 * official DX Spider Phone keypad layout (image_b53bd70f.png / image_06c8896a.png).
 */
export function SpiderPhoneKeyIcon({ variant, className = 'w-11 h-9' }: SpiderPhoneKeyIconProps) {
  switch (variant) {
    case 'dgp':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-dgp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="55%" stopColor="#be123c" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-dgp)" stroke="#fda4af" strokeWidth="1.8" />
          <path d="M4 10 Q32 4 60 10 L60 4 Q32 2 4 4 Z" fill="rgba(255,255,255,0.28)" />
          <text
            x="32"
            y="30"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="17"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="1.2"
          >
            DGP
          </text>
        </svg>
      );

    case 'ficha_visor':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-visor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="60%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-visor)" stroke="#93c5fd" strokeWidth="1.8" />
          <path d="M4 10 Q32 4 60 10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
          {/* Official Rider dual visor silhouette */}
          <path
            d="M12 24 C16 15, 27 15, 30 22 L34 22 C37 15, 48 15, 52 24 C47 32, 38 33, 33 27 L31 27 C26 33, 17 32, 12 24 Z"
            fill="#e0f2fe"
            stroke="#0f172a"
            strokeWidth="1.5"
          />
          <circle cx="32" cy="24" r="3" fill="#38bdf8" />
        </svg>
      );

    case 'mensagens':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-phone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="55%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-phone)" stroke="#fde68a" strokeWidth="1.8" />
          <path d="M5 10 Q32 5 59 10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
          <path
            d="M21 13 L27 15 L25 21 C27 25, 31 28, 35 30 L40 27 L45 33 L41 37 C34 39, 19 29, 17 19 Z"
            fill="#fffbeb"
            stroke="#78350f"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'home':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-home" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="55%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-home)" stroke="#bfdbfe" strokeWidth="1.8" />
          <path d="M5 10 Q32 5 59 10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
          <path
            d="M15 24 L32 11 L49 24 L45 24 L45 36 L36 36 L36 28 L28 28 L28 36 L19 36 L19 24 Z"
            fill="#eff6ff"
            stroke="#1e3a8a"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'configuracoes':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-gear" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="55%" stopColor="#15803d" />
              <stop offset="100%" stopColor="#14532d" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-gear)" stroke="#bbf7d0" strokeWidth="1.8" />
          <path d="M5 10 Q32 5 59 10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
          <path
            d="M29 10 L35 10 L36 14 L40 16 L43 13 L47 17 L44 21 L46 25 L50 26 L50 32 L46 33 L44 37 L47 41 L43 45 L40 42 L36 44 L35 46 L29 46 L28 44 L24 42 L21 45 L17 41 L20 37 L18 33 L14 32 L14 26 L18 25 L20 21 L17 17 L21 13 L24 16 L28 14 Z"
            transform="translate(0,-4) scale(0.86) translate(5,5)"
            fill="#f0fdf4"
            stroke="#14532d"
            strokeWidth="1.5"
          />
          <circle cx="32" cy="24" r="5" fill="#15803d" stroke="#f0fdf4" strokeWidth="1.5" />
        </svg>
      );

    case 'missoes':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-compass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#52525b" />
              <stop offset="55%" stopColor="#27272a" />
              <stop offset="100%" stopColor="#09090b" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-compass)" stroke="#a1a1aa" strokeWidth="1.8" />
          <circle cx="32" cy="24" r="14" fill="none" stroke="#e4e4e7" strokeWidth="1.6" />
          <polygon points="32,12 36,24 32,21 28,24" fill="#f5c542" />
          <polygon points="32,36 36,24 32,27 28,24" fill="#a1a1aa" />
          <text x="32" y="10" textAnchor="middle" fill="#e4e4e7" fontSize="6" fontWeight="700">
            N
          </text>
          <text x="32" y="43" textAnchor="middle" fill="#a1a1aa" fontSize="6" fontWeight="700">
            S
          </text>
          <text x="14" y="26" textAnchor="middle" fill="#a1a1aa" fontSize="6" fontWeight="700">
            W
          </text>
          <text x="50" y="26" textAnchor="middle" fill="#a1a1aa" fontSize="6" fontWeight="700">
            E
          </text>
        </svg>
      );

    case 'inventario':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-bag" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="60%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#172554" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-bag)" stroke="#93c5fd" strokeWidth="1.8" />
          <path d="M5 10 Q32 5 59 10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
          <path
            d="M25 14 L39 14 L36 18 C43 21, 46 31, 43 37 L21 37 C18 31, 21 21, 28 18 Z"
            fill="#eff6ff"
            stroke="#1e3a8a"
            strokeWidth="1.5"
          />
          <text x="32" y="32" textAnchor="middle" fill="#1d4ed8" fontSize="13" fontWeight="900">
            P
          </text>
        </svg>
      );

    case 'notificacoes':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-mail" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a3e635" />
              <stop offset="60%" stopColor="#65a30d" />
              <stop offset="100%" stopColor="#365314" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-mail)" stroke="#d9f99d" strokeWidth="1.8" />
          <path d="M5 10 Q32 5 59 10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
          <rect x="16" y="14" width="32" height="20" rx="3" fill="#f7fee7" stroke="#365314" strokeWidth="1.5" />
          <path d="M17 15 L32 26 L47 15" fill="none" stroke="#365314" strokeWidth="1.8" />
        </svg>
      );

    case 'classificacao':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-crown" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="55%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-crown)" stroke="#e2e8f0" strokeWidth="1.8" />
          <path d="M5 10 Q32 5 59 10" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
          <polygon
            points="16,34 19,16 27,25 32,14 37,25 45,16 48,34"
            fill="#f8fafc"
            stroke="#0f172a"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="17" y="35" width="30" height="3.5" rx="1.5" fill="#f5c542" />
        </svg>
      );

    case 'dados':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-dice" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb923c" />
              <stop offset="55%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-dice)" stroke="#fed7aa" strokeWidth="1.8" />
          {/* Official diagonal hazard / buckle motif + D12 */}
          <path d="M8 4 L18 4 L4 18 L4 8 Z" fill="rgba(255,255,255,0.28)" />
          <path d="M46 44 L60 30 L60 40 L56 44 Z" fill="rgba(255,255,255,0.28)" />
          <polygon
            points="32,10 44,18 40,34 24,34 20,18"
            fill="#fff7ed"
            stroke="#7f1d1d"
            strokeWidth="1.6"
          />
          <text x="32" y="27" textAnchor="middle" fill="#b91c1c" fontSize="10" fontWeight="900">
            12
          </text>
        </svg>
      );

    case 'calendario':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-cal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="60%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
          </defs>
          <path
            d="M4 4 L60 4 L60 44 L22 44 L4 30 Z"
            fill="url(#sp-cal)"
            stroke="#bae6fd"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="21" y="13" width="24" height="20" rx="3" fill="#f0f9ff" stroke="#0c4a6e" strokeWidth="1.4" />
          <line x1="21" y1="19" x2="45" y2="19" stroke="#0284c7" strokeWidth="2" />
          <circle cx="27" cy="25" r="1.8" fill="#0284c7" />
          <circle cx="33" cy="25" r="1.8" fill="#0284c7" />
          <circle cx="39" cy="25" r="1.8" fill="#0284c7" />
        </svg>
      );

    case 'desejos':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-cam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#c084fc" />
              <stop offset="55%" stopColor="#7e22ce" />
              <stop offset="100%" stopColor="#3b0764" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-cam)" stroke="#e9d5ff" strokeWidth="1.8" />
          <rect x="15" y="16" width="34" height="20" rx="4" fill="#faf5ff" stroke="#3b0764" strokeWidth="1.5" />
          <path d="M24 16 L27 11 L37 11 L40 16 Z" fill="#faf5ff" stroke="#3b0764" strokeWidth="1.4" />
          <circle cx="32" cy="26" r="6" fill="#7e22ce" stroke="#faf5ff" strokeWidth="1.5" />
        </svg>
      );

    case 'perfil':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-prof" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f87171" />
              <stop offset="55%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#450a0a" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="44" rx="8" fill="url(#sp-prof)" stroke="#fecaca" strokeWidth="1.8" />
          <circle cx="30" cy="17" r="5" fill="#fef2f2" />
          <path d="M20 35 C20 26, 40 26, 40 35 Z" fill="#fef2f2" />
          <path
            d="M42 25 C42 22, 46 22, 46 25 C46 22, 50 22, 50 25 C50 29, 46 32, 46 32 C46 32, 42 29, 42 25 Z"
            fill="#f5c542"
          />
        </svg>
      );

    case 'mestre':
      return (
        <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-gm" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f472b6" />
              <stop offset="55%" stopColor="#be185d" />
              <stop offset="100%" stopColor="#500724" />
            </linearGradient>
          </defs>
          <path
            d="M4 4 L60 4 L60 30 L42 44 L4 44 Z"
            fill="url(#sp-gm)"
            stroke="#fbcfe8"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <polygon
            points="21,28 24,16 29,22 32,14 35,22 40,16 43,28"
            fill="#fde047"
            stroke="#500724"
            strokeWidth="1.3"
          />
        </svg>
      );
  }
}

export function SpiderPhoneIdCoreCrest({
  color = '#D4AF37',
  symbol = 'DGP',
}: {
  color?: string;
  symbol?: string;
}) {
  return (
    <div
      className="relative w-16 h-16 rounded-full border-2 bg-zinc-950 flex flex-col items-center justify-center overflow-hidden shadow-[inset_0_0_16px_rgba(0,0,0,0.85)]"
      style={{
        borderColor: color || '#D4AF37',
        boxShadow: `0 0 18px ${color || '#D4AF37'}55, inset 0 0 16px rgba(0,0,0,0.85)`,
      }}
    >
      {/* Subtle geometric Geats-style V crest behind symbol */}
      <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
        <path
          d="M16 14 L26 42 L32 24 L38 42 L48 14 L42 50 L32 34 L22 50 Z"
          fill={color || '#F5C542'}
          opacity="0.22"
        />
        <polygon
          points="32,8 52,22 52,42 32,56 12,42 12,22"
          fill="none"
          stroke={color || '#D4AF37'}
          strokeWidth="2"
          opacity="0.7"
        />
      </svg>
      <span
        className="absolute font-display font-extrabold text-[11px] tracking-wider uppercase text-white drop-shadow"
        style={{ textShadow: `0 0 8px ${color || '#D4AF37'}` }}
      >
        {(symbol || 'DGP').slice(0, 5)}
      </span>
    </div>
  );
}
