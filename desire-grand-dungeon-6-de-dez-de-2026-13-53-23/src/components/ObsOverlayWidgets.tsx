import React from 'react';
import { Image as ImageIcon, ShieldAlert } from 'lucide-react';
import { getDriverVisualInfo } from '../rpg/driverAssets';
import {
  filterCharactersForObsOverlay,
  getCharacterStats,
  normalizeStreamerSettings,
  resolveCharacterEquippedBuckles,
} from '../rpg/rules';
import { AvatarImage, DriverArtwork } from './DgpVisuals';
import type { BuckleItem, Character, OverlayLayout, OverlayPosition, OverlayScale, StreamerOverlaySettings } from '../rpg/types';

export function getObsPositionContainerClasses(position?: OverlayPosition): string {
  switch (position) {
    case 'top-right':
      return 'items-start justify-end';
    case 'bottom-left':
      return 'items-end justify-start';
    case 'bottom-right':
      return 'items-end justify-end';
    case 'center':
      return 'items-center justify-center';
    case 'top-left':
    default:
      return 'items-start justify-start';
  }
}

function getLayoutClasses(layout: OverlayLayout): string {
  if (layout === 'column') return 'flex flex-col gap-3';
  if (layout === 'grid') return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3';
  return 'flex flex-wrap gap-3';
}

function getScaleFactorClasses(scale: OverlayScale): string {
  if (scale === 'compact') return 'scale-[0.88] origin-top-left';
  if (scale === 'large') return 'scale-[1.12] origin-top-left';
  return '';
}

export function ObsPvOverlayWidget({
  characters,
  settings,
  isPreview = false,
}: {
  characters: Character[];
  settings?: Partial<StreamerOverlaySettings> | null;
  isPreview?: boolean;
}) {
  const norm = normalizeStreamerSettings(settings);
  const targetChars = filterCharactersForObsOverlay(characters, norm.selectedCharacterIds);

  if (targetChars.length === 0) {
    return isPreview ? (
      <div className="p-4 rounded-xl border border-white/10 bg-zinc-950/70 text-xs text-zinc-500 text-center">
        Nenhum Rider ativo disponível para o Overlay de PV.
      </div>
    ) : null;
  }

  const orientation = norm.pvBarOrientation;

  return (
    <div
      data-testid="obs-pv-widget"
      className={`${getLayoutClasses(norm.overlayLayout)} ${isPreview ? '' : getScaleFactorClasses(norm.overlayScale)}`}
    >
      {targetChars.map((c) => {
        const stats = getCharacterStats(c);
        const pvMax = Math.max(1, stats.pvMax);
        const pvCurr = Math.max(0, c.pvCurrent);
        const pct = Math.max(0, Math.min(100, Math.round((pvCurr / pvMax) * 100)));
        const isEliminated = c.status === 'eliminado' || pvCurr <= 0;
        const isLowHp = !isEliminated && pct <= 25;
        const accent = isEliminated ? '#DC2626' : c.riderColor || '#D4AF37';
        const barFillColor = isEliminated
          ? '#991B1B'
          : isLowHp
            ? '#EF4444'
            : accent;
        const cardWidth =
          norm.overlayScale === 'compact'
            ? 'min-w-[210px]'
            : norm.overlayScale === 'large'
              ? 'min-w-[300px]'
              : 'min-w-[250px]';

        if (orientation === 'vertical') {
          return (
            <div
              key={c.id}
              data-testid={`obs-pv-card-${c.id}`}
              className={`bg-black/90 backdrop-blur-md border rounded-xl p-3 flex items-stretch gap-3 shadow-xl transition-colors ${
                isLowHp ? 'border-red-500/80 animate-pulse' : 'border-white/15'
              } ${cardWidth}`}
              style={{ borderLeftWidth: '4px', borderLeftColor: accent }}
            >
              <div className="w-4 rounded-full bg-zinc-900 border border-white/15 overflow-hidden flex flex-col justify-end shrink-0 min-h-[68px]">
                <div
                  className="w-full transition-all duration-500 ease-out rounded-full"
                  style={{ height: `${pct}%`, backgroundColor: barFillColor }}
                />
              </div>
              <div className="min-w-0 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-white truncate">
                      {c.riderName || c.civilName}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                        isEliminated
                          ? 'bg-red-950/90 text-red-400 border border-red-500/40'
                          : c.isTransformed
                            ? 'bg-[#D4AF37]/20 text-[#F5C542] border border-[#D4AF37]/40'
                            : 'bg-zinc-900 text-zinc-400 border border-white/10'
                      }`}
                    >
                      {isEliminated ? 'LOSE' : c.isTransformed ? 'RIDER' : 'CIVIL'}
                    </span>
                  </div>
                  {c.civilName && c.civilName !== c.riderName && (
                    <div className="text-[11px] text-zinc-400 truncate">{c.civilName}</div>
                  )}
                </div>
                <div className="flex items-baseline justify-between gap-2 pt-2">
                  <span className="font-mono text-lg font-extrabold text-white tabular-nums">
                    {pvCurr}
                    <span className="text-xs text-zinc-400 font-normal">/{pvMax} PV</span>
                  </span>
                  <span className="font-mono text-xs text-zinc-300 tabular-nums">{pct}%</span>
                </div>
              </div>
            </div>
          );
        }

        if (orientation === 'numeric') {
          return (
            <div
              key={c.id}
              data-testid={`obs-pv-card-${c.id}`}
              className={`bg-black/90 backdrop-blur-md border rounded-xl px-4 py-3 shadow-xl transition-colors ${
                isLowHp ? 'border-red-500/80 animate-pulse' : 'border-white/15'
              } ${cardWidth}`}
              style={{ borderTopWidth: '3px', borderTopColor: accent }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-white truncate">
                    {c.riderName || c.civilName}
                  </div>
                  {c.civilName && c.civilName !== c.riderName && (
                    <div className="text-[11px] text-zinc-400 truncate">{c.civilName}</div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-xl font-black text-white tabular-nums leading-none">
                    {pvCurr}
                    <span className="text-xs text-zinc-400 font-normal">/{pvMax}</span>
                  </div>
                  <div
                    className={`font-mono text-[10px] font-bold mt-1 ${
                      isEliminated ? 'text-red-400' : isLowHp ? 'text-red-400' : 'text-[#F5C542]'
                    }`}
                  >
                    {isEliminated ? 'LOSE · 0%' : `${pct}% PV`}
                  </div>
                </div>
              </div>
            </div>
          );
        }

        // Default: horizontal bar
        return (
          <div
            key={c.id}
            data-testid={`obs-pv-card-${c.id}`}
            className={`bg-black/90 backdrop-blur-md border rounded-xl p-3.5 space-y-2 shadow-xl transition-colors ${
              isLowHp ? 'border-red-500/80 animate-pulse' : 'border-white/15'
            } ${cardWidth}`}
            style={{ borderLeftWidth: '4px', borderLeftColor: accent }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-white truncate">
                  {c.riderName || c.civilName}
                </div>
                {c.civilName && c.civilName !== c.riderName && (
                  <div className="text-[11px] text-zinc-400 truncate">{c.civilName}</div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isLowHp && (
                  <ShieldAlert className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                )}
                <span className="font-mono text-sm font-extrabold text-white tabular-nums">
                  {pvCurr}
                  <span className="text-xs text-zinc-400 font-normal">/{pvMax}</span>
                </span>
              </div>
            </div>

            <div className="w-full h-3 rounded-full bg-zinc-900 border border-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{ width: `${pct}%`, backgroundColor: barFillColor }}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
              <span>{isEliminated ? 'ELIMINADO · LOSE' : c.isTransformed ? 'RIDER ATIVO' : 'FORMA CIVIL'}</span>
              <span>{pct}% PV</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ObsEquipmentOverlayWidget({
  characters,
  buckles,
  settings,
  isPreview = false,
}: {
  characters: Character[];
  buckles: BuckleItem[];
  settings?: Partial<StreamerOverlaySettings> | null;
  isPreview?: boolean;
}) {
  const norm = normalizeStreamerSettings(settings);
  const targetChars = filterCharactersForObsOverlay(characters, norm.selectedCharacterIds);

  if (targetChars.length === 0) {
    return isPreview ? (
      <div className="p-4 rounded-xl border border-white/10 bg-zinc-950/70 text-xs text-zinc-500 text-center">
        Nenhum Rider ativo disponível para o Overlay de Equipamentos.
      </div>
    ) : null;
  }

  return (
    <div
      data-testid="obs-equipment-widget"
      className={`${getLayoutClasses(norm.overlayLayout)} ${isPreview ? '' : getScaleFactorClasses(norm.overlayScale)}`}
    >
      {targetChars.map((c) => {
        const isEliminated = c.status === 'eliminado';
        const accent = isEliminated ? '#DC2626' : c.riderColor || '#D4AF37';
        const driverVisual = getDriverVisualInfo(c.driver, c.isTransformed, c.driverImageUrl);
        const equippedBuckles = resolveCharacterEquippedBuckles(c, buckles);
        const cardWidth =
          norm.overlayScale === 'compact'
            ? 'min-w-[290px] max-w-[340px]'
            : norm.overlayScale === 'large'
              ? 'min-w-[380px] max-w-[440px]'
              : 'min-w-[330px] max-w-[390px]';

        return (
          <div
            key={c.id}
            data-testid={`obs-equipment-card-${c.id}`}
            className={`bg-black/92 backdrop-blur-md border border-white/15 rounded-2xl overflow-hidden shadow-2xl ${cardWidth}`}
          >
            {/* Accent top bar & Rider Header */}
            <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-zinc-950/80">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-white truncate">
                  {c.riderName || c.civilName}
                </div>
                {c.civilName && c.civilName !== c.riderName && (
                  <div className="text-[11px] text-zinc-400 truncate">{c.civilName}</div>
                )}
              </div>
              <span
                className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded shrink-0 ${
                  isEliminated
                    ? 'bg-red-950/90 text-red-400 border border-red-500/40'
                    : c.isTransformed
                      ? 'bg-[#D4AF37]/20 text-[#F5C542] border border-[#D4AF37]/40'
                      : 'bg-zinc-900 text-zinc-300 border border-white/15'
                }`}
              >
                {isEliminated ? 'LOSE' : c.isTransformed ? 'ATIVO' : 'CIVIL'}
              </span>
            </div>

            {/* Image-first equipment visual row: ID Core + Driver + Equipped Buckles */}
            <div className="p-3 space-y-2.5">
              <div className="grid grid-cols-[74px_1fr] gap-2.5 items-stretch">
                {/* ID Core visual tile */}
                <div className="rounded-xl bg-zinc-900/80 border border-white/10 p-1.5 flex flex-col items-center justify-between">
                  <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-400">
                    ID Core
                  </span>
                  <div className="w-14 h-14 flex items-center justify-center overflow-hidden my-0.5">
                    {c.idCoreImageUrl ? (
                      <img
                        src={c.idCoreImageUrl}
                        alt={`ID Core ${c.riderName}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div
                        className="w-12 h-12 hex-clip flex items-center justify-center p-[2px]"
                        style={{ backgroundColor: accent }}
                      >
                        <div className="w-full h-full hex-clip bg-zinc-950 flex items-center justify-center px-1 text-center">
                          <span className="font-display font-bold text-[10px] text-white truncate max-w-full">
                            {c.idCoreSymbol || c.riderMotif || 'DGP'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="text-[9px] text-zinc-300 truncate max-w-full">
                    {c.riderMotif || 'Rider'}
                  </span>
                </div>

                {/* Driver visual tile */}
                <div className="rounded-xl bg-zinc-900/80 border border-white/10 p-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-zinc-200 truncate">
                      {driverVisual.label}
                    </span>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-black/70 border border-white/10 text-[#F5C542] shrink-0">
                      {driverVisual.badge}
                    </span>
                  </div>
                  <div className="h-16 flex items-center justify-center overflow-hidden mt-1">
                    <DriverArtwork
                      driver={c.driver}
                      isTransformed={c.isTransformed}
                      customDriverImageUrl={c.driverImageUrl}
                      accentColor={accent}
                    />
                  </div>
                </div>
              </div>

              {/* Equipped Buckles ONLY */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  <span>Raise Buckles Equipados</span>
                  <span>{equippedBuckles.length}</span>
                </div>
                {equippedBuckles.length === 0 ? (
                  <div className="px-3 py-2 rounded-lg bg-zinc-900/50 border border-white/10 text-[11px] text-zinc-500 text-center">
                    Nenhum Buckle acoplado
                  </div>
                ) : (
                  <div
                    className={`grid gap-2 ${
                      equippedBuckles.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {equippedBuckles.map((b, idx) => (
                      <div
                        key={`${b.id}-${idx}`}
                        data-testid={`obs-equipped-buckle-${c.id}-${b.id}`}
                        className="rounded-xl bg-zinc-900/85 border border-[#D4AF37]/35 p-2 flex items-center gap-2"
                      >
                        <div className="w-10 h-10 rounded-lg bg-zinc-950 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                          {b.imageUrl ? (
                            <img
                              src={b.imageUrl}
                              alt={b.name}
                              className="w-full h-full object-contain p-0.5"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-zinc-600" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-white truncate">
                            {b.name}
                          </div>
                          <div className="text-[9px] font-mono text-[#F5C542]">
                            {idx === 0 ? 'Principal' : idx === 1 ? 'Secundário' : b.category}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
