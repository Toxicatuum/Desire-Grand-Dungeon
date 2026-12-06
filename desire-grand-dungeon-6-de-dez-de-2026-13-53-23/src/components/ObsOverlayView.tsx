import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Dices, Megaphone, ScrollText, Shield, Swords } from 'lucide-react';
import { OFFICIAL_DGP_EMBLEM_URL } from '../rpg/driverAssets';
import {
  calculateDerivedStats,
  getEffectiveAttributes,
  normalizeStreamerSettings,
} from '../rpg/rules';
import type {
  Announcement,
  BuckleItem,
  Character,
  CombatSession,
  DiceRollRecord,
  Mission,
  StreamerOverlaySettings,
} from '../rpg/types';
import { AvatarImage } from './DgpVisuals';
import {
  getObsPositionContainerClasses,
  ObsEquipmentOverlayWidget,
  ObsPvOverlayWidget,
} from './ObsOverlayWidgets';

interface ObsSnapshot {
  config: { campaignName: string; seasonTitle: string };
  streamer: StreamerOverlaySettings;
  combat: CombatSession;
  characters: Character[];
  buckles?: BuckleItem[];
  missions: Mission[];
  announcements: Announcement[];
  diceRolls: DiceRollRecord[];
}

export function ObsOverlayView({ overlayType }: { overlayType: string }) {
  const [data, setData] = useState<ObsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const token =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('token') || ''
      : '';

  useEffect(() => {
    document.body.style.background = 'transparent';
    document.documentElement.style.background = 'transparent';

    if (!token) {
      setError('Token OBS ausente na URL.');
      return;
    }

    const fetchSnapshot = () =>
      fetch(`/api/obs/state?token=${encodeURIComponent(token)}`)
        .then(async (res) => {
          if (!res.ok) {
            const j = await res.json().catch(() => ({}));
            throw new Error(j.error || 'Token OBS inválido.');
          }
          return res.json();
        })
        .then((snap: ObsSnapshot) => {
          setError(null);
          setData(snap);
        })
        .catch((err: Error) => setError(err.message));

    void fetchSnapshot();

    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connectWs = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(
        `${proto}//${window.location.host}/ws?obsToken=${encodeURIComponent(token)}`,
      );
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === 'obs:sync' && msg.payload) {
            setError(null);
            setData(msg.payload);
          }
        } catch {
          // Ignore parse error
        }
      };
      ws.onclose = (ev) => {
        if (!closed) {
          void fetchSnapshot();
          if (ev.code === 1008) {
            setError('Token OBS inválido ou revogado.');
            return;
          }
          reconnectTimer = setTimeout(() => {
            if (!closed) connectWs();
          }, 3000);
        }
      };
    };

    connectWs();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black/80 text-red-300 p-6 font-sans text-sm">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="min-h-screen bg-transparent" />;
  }

  const { combat, characters, missions, announcements, diceRolls, config } = data;
  const streamer = normalizeStreamerSettings(data.streamer);
  const buckles = data.buckles || [];
  const featuredChar =
    characters.find((c) => c.id === streamer.featuredCharacterId) ||
    characters.find((c) => c.status === 'ativo') ||
    characters[0];
  const latestRoll = diceRolls[0];
  const activeMission = missions[0];
  const latestAnn = announcements[0];

  const EventBanner = (
    <AnimatePresence>
      {streamer.activeEvent && (
        <motion.div
          key={streamer.activeEvent.id}
          initial={{ opacity: 0, y: -24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16 }}
          className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-black/95 border-2 px-8 py-4 rounded-xl shadow-2xl text-center min-w-[380px]"
          style={{ borderColor: streamer.activeEvent.accentColor }}
        >
          <div
            className="font-display text-2xl font-extrabold tracking-wider"
            style={{ color: streamer.activeEvent.accentColor }}
          >
            {streamer.activeEvent.title}
          </div>
          <div className="text-xs text-zinc-200 mt-1">{streamer.activeEvent.subtitle}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // Full 16:9 Broadcast Scene
  if (overlayType === 'scene') {
    return (
      <div className="min-h-screen bg-[#09090B] dgp-grid-bg text-white p-8 flex flex-col justify-between relative overflow-hidden">
        {EventBanner}
        <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-full bg-black border border-[#D4AF37]/40 overflow-hidden shrink-0 flex items-center justify-center">
              <img
                src={OFFICIAL_DGP_EMBLEM_URL}
                alt="DGP"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center scale-[1.12]"
              />
            </div>
            <div>
              <div className="font-display text-2xl font-bold">{config.campaignName}</div>
              <div className="text-xs text-[#F5C542]">{streamer.scene}</div>
            </div>
          </div>
          <div className="font-mono text-sm text-zinc-300">{config.seasonTitle}</div>
        </div>

        <div className="grid grid-cols-3 gap-6 my-auto py-6">
          <div className="col-span-2 space-y-4">
            {combat.isActive && streamer.showCombat ? (
              <div className="bg-zinc-950/90 border border-red-500/40 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="font-display text-xl font-bold flex items-center gap-2">
                    <Swords className="w-5 h-5 text-red-400" aria-hidden="true" />
                    {combat.title}
                  </div>
                  <span className="font-mono text-sm text-[#F5C542]">Rodada {combat.round}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {combat.participants.map((p, i) => (
                    <div
                      key={p.id}
                      className={`p-3 rounded-xl border ${
                        i === combat.currentTurnIndex
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15'
                          : 'border-white/10 bg-zinc-900/70'
                      }`}
                    >
                      <div className="font-bold text-sm">
                        {p.sourceType === 'enemy' ? p.name : p.riderName || p.name}
                      </div>
                      <div className="font-mono text-xs text-zinc-300 mt-1">
                        PV {p.pvCurrent}/{p.pvMax} · PE {p.peCurrent}/{p.peMax} · DEF {p.defense}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              streamer.showPlayersHud && (
                <div className="grid grid-cols-2 gap-4">
                  {characters.slice(0, 6).map((c) => {
                    const stats = calculateDerivedStats(
                      getEffectiveAttributes(
                        c.civilAttributes,
                        c.isTransformed,
                        c.forms.find((f) => f.id === c.activeFormId),
                      ),
                    );
                    return (
                      <div
                        key={c.id}
                        className="bg-zinc-950/90 border border-[#D4AF37]/30 rounded-xl p-4 flex items-center gap-3"
                      >
                        <AvatarImage
                          src={c.riderAvatarUrl || c.civilAvatarUrl}
                          alt={c.riderName}
                          fallbackText={c.riderName}
                          accentColor={c.riderColor}
                          className="w-14 h-14 rounded-xl"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-display font-bold text-base truncate">
                            {c.riderName}
                          </div>
                          <div className="font-mono text-xs text-zinc-300">
                            PV {c.pvCurrent}/{stats.pvMax} · PE {c.peCurrent}/{stats.peMax}
                          </div>
                          <div className="font-mono text-xs text-[#F5C542]">{c.score} pts</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>

          <div className="space-y-4">
            {streamer.showDice && latestRoll && (
              <div className="bg-zinc-950/90 border border-[#D4AF37]/50 rounded-xl p-4">
                <div className="text-xs text-[#F5C542] flex items-center gap-1.5">
                  <Dices className="w-4 h-4" aria-hidden="true" />
                  Última Rolagem
                </div>
                <div className="text-sm font-bold mt-1">{latestRoll.rollerName}</div>
                <div className="font-mono text-3xl font-bold text-[#F5C542] mt-1">
                  {latestRoll.total}
                </div>
                <div className="text-xs text-zinc-400">
                  {latestRoll.label} ({latestRoll.count}d{latestRoll.dieType})
                </div>
              </div>
            )}
            {streamer.showMissionInfo && activeMission && (
              <div className="bg-zinc-950/90 border border-white/15 rounded-xl p-4 space-y-1">
                <div className="text-xs text-[#D4AF37] flex items-center gap-1.5">
                  <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
                  Missão Ativa
                </div>
                <div className="font-bold text-sm">{activeMission.title}</div>
                <div className="text-xs text-zinc-400">{activeMission.rewards}</div>
              </div>
            )}
          </div>
        </div>

        {streamer.showAnnouncements && latestAnn && (
          <div className="bg-zinc-950/90 border border-[#D4AF37]/30 rounded-xl px-5 py-3 flex items-start gap-3">
            <Megaphone className="w-4 h-4 text-[#F5C542] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs leading-relaxed">
              <span className="font-semibold text-[#F5C542] mr-2">{latestAnn.title}:</span>
              <span className="text-zinc-200">{latestAnn.content}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Dedicated PV Overlay
  if (overlayType === 'pv') {
    return (
      <div
        className={`min-h-screen bg-transparent p-6 text-white flex ${getObsPositionContainerClasses(streamer.overlayPosition)}`}
      >
        {EventBanner}
        {streamer.showPvOverlay && (
          <ObsPvOverlayWidget characters={characters} settings={streamer} />
        )}
      </div>
    );
  }

  // Dedicated Rider Equipment Overlay (Driver, ID Core, Equipped Buckles)
  if (overlayType === 'equipment') {
    return (
      <div
        className={`min-h-screen bg-transparent p-6 text-white flex ${getObsPositionContainerClasses(streamer.overlayPosition)}`}
      >
        {EventBanner}
        {streamer.showEquipmentOverlay && (
          <ObsEquipmentOverlayWidget
            characters={characters}
            buckles={buckles}
            settings={streamer}
          />
        )}
      </div>
    );
  }

  // Transparent individual OBS overlays
  return (
    <div className="min-h-screen bg-transparent p-6 text-white">
      {EventBanner}

      {(overlayType === 'main' || overlayType === 'players') && streamer.showPlayersHud && (
        <div className="flex flex-wrap gap-3">
          {characters.map((c) => {
            const stats = calculateDerivedStats(
              getEffectiveAttributes(
                c.civilAttributes,
                c.isTransformed,
                c.forms.find((f) => f.id === c.activeFormId),
              ),
            );
            return (
              <div
                key={c.id}
                className="bg-black/85 backdrop-blur-md border border-[#D4AF37]/50 rounded-xl p-3 flex items-center gap-3 min-w-[230px]"
              >
                <AvatarImage
                  src={c.riderAvatarUrl || c.civilAvatarUrl}
                  alt={c.riderName}
                  fallbackText={c.riderName}
                  accentColor={c.riderColor}
                  className="w-12 h-12 rounded-lg"
                />
                <div>
                  <div className="font-display font-bold text-sm">{c.riderName}</div>
                  <div className="font-mono text-xs text-zinc-200">
                    PV <strong className="text-red-400">{c.pvCurrent}/{stats.pvMax}</strong> · PE{' '}
                    <strong className="text-[#F5C542]">{c.peCurrent}/{stats.peMax}</strong>
                  </div>
                  <div className="font-mono text-[11px] text-zinc-400">
                    DEF {stats.defense} · {c.status === 'eliminado' ? 'LOSE' : `${c.score} pts`}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {overlayType === 'sheet' && featuredChar && (
        <div className="max-w-sm bg-black/90 border-2 border-[#D4AF37]/60 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-3">
            <AvatarImage
              src={featuredChar.riderAvatarUrl || featuredChar.civilAvatarUrl}
              alt={featuredChar.riderName}
              fallbackText={featuredChar.riderName}
              accentColor={featuredChar.riderColor}
              className="w-14 h-14 rounded-xl"
            />
            <div>
              <div className="font-display font-bold text-lg">{featuredChar.riderName}</div>
              <div className="text-xs text-[#F5C542]">{featuredChar.driver}</div>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs">
            <div className="bg-zinc-900 p-2 rounded">
              <div className="text-zinc-400">MEN</div>
              <div className="font-bold text-base">{featuredChar.civilAttributes.mental}</div>
            </div>
            <div className="bg-zinc-900 p-2 rounded">
              <div className="text-zinc-400">FIS</div>
              <div className="font-bold text-base">{featuredChar.civilAttributes.fisico}</div>
            </div>
            <div className="bg-zinc-900 p-2 rounded">
              <div className="text-zinc-400">AGI</div>
              <div className="font-bold text-base">{featuredChar.civilAttributes.agilidade}</div>
            </div>
            <div className="bg-zinc-900 p-2 rounded">
              <div className="text-zinc-400">FOC</div>
              <div className="font-bold text-base">{featuredChar.civilAttributes.foco}</div>
            </div>
          </div>
        </div>
      )}

      {(overlayType === 'combat' || overlayType === 'turn-order') &&
        combat.isActive &&
        streamer.showCombat && (
          <div className="max-w-xl bg-black/90 border border-red-500/50 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-base flex items-center gap-2">
                <Swords className="w-4 h-4 text-red-400" aria-hidden="true" />
                {combat.title}
              </span>
              <span className="font-mono text-xs text-[#F5C542]">Rodada {combat.round}</span>
            </div>
            <div className="space-y-1.5">
              {combat.participants.map((p, idx) => (
                <div
                  key={p.id}
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between text-xs ${
                    idx === combat.currentTurnIndex
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white'
                      : 'bg-zinc-900/80 border-white/10 text-zinc-300'
                  }`}
                >
                  <span className="font-semibold">
                    {p.sourceType === 'enemy' ? p.name : p.riderName || p.name}
                  </span>
                  <span className="font-mono">
                    PV {p.pvCurrent}/{p.pvMax} · PE {p.peCurrent}/{p.peMax}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      {overlayType === 'dice' && streamer.showDice && latestRoll && (
        <div className="max-w-xs bg-black/90 border-2 border-[#D4AF37] rounded-2xl p-5 space-y-1">
          <div className="text-xs text-[#F5C542]">{latestRoll.rollerName}</div>
          <div className="text-sm font-semibold">{latestRoll.label}</div>
          <div className="font-mono text-4xl font-bold text-white">{latestRoll.total}</div>
          <div className="font-mono text-xs text-zinc-400">
            {latestRoll.count}d{latestRoll.dieType} [{latestRoll.results.join(', ')}] +{' '}
            {latestRoll.modifier}
          </div>
        </div>
      )}

      {overlayType === 'scoreboard' && streamer.showScoreboard && (
        <div className="max-w-md bg-black/90 border border-[#D4AF37]/50 rounded-2xl p-5 space-y-2.5">
          <div className="font-display font-bold text-base text-[#F5C542] flex items-center gap-2">
            <Shield className="w-4 h-4" aria-hidden="true" />
            Classificação Desire Grand Prix
          </div>
          {[...characters]
            .sort((a, b) => b.score - a.score)
            .map((c, idx) => (
              <div
                key={c.id}
                className="flex items-center justify-between text-xs py-1.5 border-b border-white/10 last:border-b-0"
              >
                <span className="font-semibold">
                  #{idx + 1} {c.riderName}
                </span>
                <span
                  className={`font-mono font-bold ${
                    c.status === 'eliminado' ? 'text-red-500' : 'text-[#F5C542]'
                  }`}
                >
                  {c.status === 'eliminado' ? 'LOSE' : `${c.score} pts`}
                </span>
              </div>
            ))}
        </div>
      )}

      {overlayType === 'announcements' && streamer.showAnnouncements && latestAnn && (
        <div className="max-w-xl bg-black/90 border border-[#D4AF37]/60 rounded-xl p-4">
          <div className="text-xs text-[#F5C542] font-bold">{latestAnn.title}</div>
          <div className="text-sm text-zinc-100 mt-1">{latestAnn.content}</div>
        </div>
      )}

      {overlayType === 'mission' && streamer.showMissionInfo && activeMission && (
        <div className="max-w-md bg-black/90 border border-[#D4AF37]/50 rounded-xl p-4 space-y-1">
          <div className="text-xs text-[#F5C542] font-semibold">{activeMission.type}</div>
          <div className="font-display font-bold text-base">{activeMission.title}</div>
          <div className="text-xs text-zinc-300">{activeMission.description}</div>
        </div>
      )}
    </div>
  );
}
