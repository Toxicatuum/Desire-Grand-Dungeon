import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Radio,
  RefreshCw,
  Sparkles,
  Tv,
  XCircle,
} from 'lucide-react';
import { apiFetch, type AppStatePayload } from '../lib/api';
import type { StreamerOverlaySettings, StreamerScene } from '../rpg/types';

const SCENES: StreamerScene[] = [
  'Início da Live',
  'Espera / Pré-sessão',
  'Pausa',
  'Cena de Jogo',
  'Combate',
  'Encerramento',
  'Resultado da Missão',
  'Classificação DGP',
];

const VISUAL_EVENTS: Array<{
  type: NonNullable<StreamerOverlaySettings['activeEvent']>['type'];
  label: string;
  defaultTitle: string;
  defaultSubtitle: string;
  color: string;
}> = [
  {
    type: 'henshin',
    label: 'Henshin!',
    defaultTitle: 'HENSHIN!',
    defaultSubtitle: 'Transformação de Kamen Rider ativada na arena',
    color: '#F5C542',
  },
  {
    type: 'new_participant',
    label: 'Novo Participante',
    defaultTitle: 'NOVO PARTICIPANTE',
    defaultSubtitle: 'Um novo Rider ingressou no Desire Grand Prix',
    color: '#38BDF8',
  },
  {
    type: 'mission_start',
    label: 'Início de Missão',
    defaultTitle: 'INÍCIO DE MISSÃO',
    defaultSubtitle: 'Diretriz oficial liberada pelo Game Master',
    color: '#F5C542',
  },
  {
    type: 'dgp_announcement',
    label: 'Aviso Oficial DGP',
    defaultTitle: 'COMUNICADO DGP',
    defaultSubtitle: 'Atenção todos os participantes da rodada',
    color: '#FAFAFA',
  },
  {
    type: 'jyamato_appears',
    label: 'Aparição de Jyamato',
    defaultTitle: 'ALERTA JYAMA',
    defaultSubtitle: 'Ameaça Jyamato detectada no setor!',
    color: '#DC2626',
  },
  {
    type: 'combat_start',
    label: 'Início de Combate',
    defaultTitle: 'COMBATE INICIADO',
    defaultSubtitle: 'Ordem de iniciativa travada na Arena DGP',
    color: '#EF4444',
  },
  {
    type: 'rider_eliminated',
    label: 'Rider Eliminado (LOSE)',
    defaultTitle: 'RIDER ELIMINADO · LOSE',
    defaultSubtitle: 'ID Core desativado do Desire Grand Prix',
    color: '#DC2626',
  },
  {
    type: 'mission_victory',
    label: 'Vitória da Missão',
    defaultTitle: 'MISSÃO CONCLUÍDA',
    defaultSubtitle: 'Objetivo alcançado — Pontuação DGP atualizada',
    color: '#16A34A',
  },
];

const OVERLAY_LINKS = [
  { id: 'main', label: 'Overlay Principal da Campanha (HUD Completo)' },
  { id: 'players', label: 'Overlay HUD de Jogadores / Riders' },
  { id: 'sheet', label: 'Overlay Ficha do Rider em Destaque' },
  { id: 'combat', label: 'Overlay de Combate Ativo' },
  { id: 'turn-order', label: 'Overlay Ordem de Turnos' },
  { id: 'dice', label: 'Overlay de Rolagem de Dados' },
  { id: 'scoreboard', label: 'Overlay Classificação / Ranking DGP' },
  { id: 'announcements', label: 'Overlay de Avisos e Notificações' },
  { id: 'mission', label: 'Overlay de Missão Ativa' },
  { id: 'scene', label: 'Cena Completa de Transmissão (16:9)' },
] as const;

export function StreamerControlPanel({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [eventSubtitle, setEventSubtitle] = useState('');
  const activeToken =
    state.obsTokens.find((t) => t.is_active === 1)?.token_value || '';

  const updateStreamer = async (patch: Partial<StreamerOverlaySettings>) => {
    await apiFetch('/api/master/streamer', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await onReload();
  };

  const buildObsUrl = (overlayType: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/obs/${overlayType}?token=${encodeURIComponent(activeToken)}`;
  };

  const copyUrl = async (overlayType: string) => {
    const url = buildObsUrl(overlayType);
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedId(overlayType);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const triggerEvent = async (preset: (typeof VISUAL_EVENTS)[number]) => {
    await updateStreamer({
      activeEvent: {
        id: `evt-${Date.now()}`,
        type: preset.type,
        title: eventTitle.trim() || preset.defaultTitle,
        subtitle: eventSubtitle.trim() || preset.defaultSubtitle,
        accentColor: preset.color,
        triggeredAt: new Date().toISOString(),
      },
    });
  };

  const toggleVisibilityKeys: Array<[keyof StreamerOverlaySettings, string]> = [
    ['showMainHud', 'HUD Principal'],
    ['showPlayersHud', 'HUD Jogadores'],
    ['showCombat', 'Combate'],
    ['showTurnOrder', 'Ordem de Turnos'],
    ['showDice', 'Rolagem de Dados'],
    ['showScoreboard', 'Placar DGP'],
    ['showAnnouncements', 'Avisos Oficiais'],
    ['showMissionInfo', 'Missão Atual'],
    ['autoShowDiceOnRoll', 'Auto-Exibir Dados'],
  ];

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-[#D4AF37]/40 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-[#F5C542] font-medium flex items-center gap-1.5">
              <Radio className="w-4 h-4" aria-hidden="true" />
              Modo Streamer · Integração OBS Studio (Somente Leitura)
            </div>
            <h3 className="font-display text-xl font-bold text-white mt-0.5">
              Central de Transmissão Ao Vivo
            </h3>
            <p className="text-xs text-zinc-400">
              Links autenticados por token exclusivo · Desejos secretos, notas do Mestre e chats
              privados nunca são enviados aos overlays.
            </p>
          </div>
          {state.obsTokens[0] && (
            <button
              type="button"
              onClick={async () => {
                await apiFetch('/api/master/obs-tokens', {
                  method: 'POST',
                  body: JSON.stringify({ action: 'regenerate', id: state.obsTokens[0].id }),
                });
                await onReload();
              }}
              className="px-3.5 py-2 text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-200 rounded-lg inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Regenerar Token OBS
            </button>
          )}
        </div>

        {/* Cenas de Transmissão */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
            <Tv className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
            Cena Ativa de Transmissão
          </div>
          <div className="flex flex-wrap gap-2">
            {SCENES.map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => updateStreamer({ scene: sc })}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  state.streamer.scene === sc
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-zinc-900 text-zinc-300 border-white/10 hover:bg-zinc-800'
                }`}
              >
                {sc}
              </button>
            ))}
          </div>
        </div>

        {/* Toggles de Visibilidade */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
            <Eye className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
            Elementos Visíveis na Transmissão
          </div>
          <div className="flex flex-wrap gap-2">
            {toggleVisibilityKeys.map(([key, label]) => {
              const active = Boolean(state.streamer[key]);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateStreamer({ [key]: !active })}
                  className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                    active
                      ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                      : 'bg-zinc-900 border-white/10 text-zinc-500'
                  }`}
                >
                  {label}: {active ? 'Visível' : 'Oculto'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Personagem em Destaque */}
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="obs-feat" className="text-xs text-zinc-400">
            Rider em Destaque (Overlay de Ficha):
          </label>
          <select
            id="obs-feat"
            value={state.streamer.featuredCharacterId || ''}
            onChange={(e) =>
              updateStreamer({ featuredCharacterId: e.target.value || null })
            }
            className="px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          >
            <option value="">Automático (Primeiro Rider Ativo)</option>
            {state.characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.riderName} ({c.civilName})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Disparador de Eventos Visuais */}
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h4 className="font-display font-bold text-base text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
            Disparar Evento Visual Ao Vivo no OBS
          </h4>
          {state.streamer.activeEvent && (
            <button
              type="button"
              onClick={() => updateStreamer({ activeEvent: null })}
              className="px-3 py-1 text-xs bg-red-950/70 border border-red-500/40 text-red-200 rounded-lg inline-flex items-center gap-1"
            >
              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Limpar Evento da Tela
            </button>
          )}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Título customizado (opcional)"
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="text"
            placeholder="Subtítulo customizado (opcional)"
            value={eventSubtitle}
            onChange={(e) => setEventSubtitle(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {VISUAL_EVENTS.map((ev) => (
            <button
              key={ev.type}
              type="button"
              onClick={() => triggerEvent(ev)}
              className="px-3 py-2 text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded-lg text-white"
            >
              {ev.label}
            </button>
          ))}
        </div>
      </div>

      {/* URLs OBS Browser Source */}
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3">
        <h4 className="font-display font-bold text-base text-white">
          Fontes de Navegador OBS Studio (Browser Source 1920x1080)
        </h4>
        <div className="space-y-2">
          {OVERLAY_LINKS.map((item) => {
            const url = buildObsUrl(item.id);
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className="p-3 bg-zinc-900/70 border border-white/10 rounded-lg flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white">{item.label}</div>
                  <div className="font-mono text-[11px] text-zinc-400 truncate">{url}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyUrl(item.id)}
                    className="px-3 py-1.5 text-xs bg-[#D4AF37] text-black font-semibold rounded-lg inline-flex items-center gap-1"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copiar URL
                      </>
                    )}
                  </button>
                  <a
                    href={`/obs/${item.id}?token=${encodeURIComponent(activeToken)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 text-xs bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Abrir
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
