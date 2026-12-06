import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  KeyRound,
  LayoutGrid,
  Plus,
  Radio,
  RefreshCw,
  ShieldOff,
  Sparkles,
  Tv,
  XCircle,
} from 'lucide-react';
import { apiFetch, type AppStatePayload } from '../lib/api';
import { normalizeStreamerSettings } from '../rpg/rules';
import type {
  OverlayLayout,
  OverlayPosition,
  OverlayScale,
  PvBarOrientation,
  StreamerOverlaySettings,
  StreamerScene,
} from '../rpg/types';
import { ObsEquipmentOverlayWidget, ObsPvOverlayWidget } from './ObsOverlayWidgets';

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
  { id: 'pv', label: 'Overlay de PV dos Riders (Tempo Real)' },
  { id: 'equipment', label: 'Overlay de Equipamentos do Rider (Driver, Buckles & ID Core)' },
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
  const [newTokenLabel, setNewTokenLabel] = useState('');
  const [selectedTokenId, setSelectedTokenId] = useState<string>('');
  const [tokenBusy, setTokenBusy] = useState(false);

  const streamer = normalizeStreamerSettings(state.streamer);
  const activeTokens = state.obsTokens.filter((t) => t.is_active === 1);
  const chosenToken =
    activeTokens.find((t) => t.id === selectedTokenId) || activeTokens[0] || null;
  const activeTokenValue = chosenToken?.token_value || '';
  const selectableCharacters = state.characters.filter((c) => !c.archived);

  const updateStreamer = async (patch: Partial<StreamerOverlaySettings>) => {
    await apiFetch('/api/master/streamer', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await onReload();
  };

  const buildObsUrl = (overlayType: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/obs/${overlayType}?token=${encodeURIComponent(activeTokenValue)}`;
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

  const handleToggleCharacterFilter = (charId: string) => {
    const current = streamer.selectedCharacterIds;
    const exists = current.includes(charId);
    const next = exists ? current.filter((id) => id !== charId) : [...current, charId];
    void updateStreamer({ selectedCharacterIds: next });
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setTokenBusy(true);
    try {
      await apiFetch('/api/master/obs-tokens', {
        method: 'POST',
        body: JSON.stringify({ label: newTokenLabel.trim() || 'Nova Cena OBS' }),
      });
      setNewTokenLabel('');
      await onReload();
    } finally {
      setTokenBusy(false);
    }
  };

  const handleTokenAction = async (action: 'regenerate' | 'revoke', id: string) => {
    setTokenBusy(true);
    try {
      await apiFetch('/api/master/obs-tokens', {
        method: 'POST',
        body: JSON.stringify({ action, id }),
      });
      await onReload();
    } finally {
      setTokenBusy(false);
    }
  };

  const toggleVisibilityKeys: Array<[keyof StreamerOverlaySettings, string]> = [
    ['showPvOverlay', 'Overlay PV'],
    ['showEquipmentOverlay', 'Overlay Equipamentos'],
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
      {/* Controles da Central de Transmissão */}
      <div className="bg-zinc-950 border border-[#D4AF37]/40 rounded-xl p-5 space-y-5">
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
                  streamer.scene === sc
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
              const active = Boolean(streamer[key]);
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

        {/* Layout, Orientação PV, Escala e Posição */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-white/10">
          <div>
            <label htmlFor="obs-pv-ori" className="block text-[11px] text-zinc-400 mb-1">
              Orientação da Barra de PV
            </label>
            <select
              id="obs-pv-ori"
              value={streamer.pvBarOrientation}
              onChange={(e) =>
                updateStreamer({ pvBarOrientation: e.target.value as PvBarOrientation })
              }
              className="w-full px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="horizontal">Horizontal (Barra Clássica)</option>
              <option value="vertical">Vertical (Medidor Lateral)</option>
              <option value="numeric">Numérico Minimalista</option>
            </select>
          </div>
          <div>
            <label htmlFor="obs-scale" className="block text-[11px] text-zinc-400 mb-1">
              Escala dos Overlays
            </label>
            <select
              id="obs-scale"
              value={streamer.overlayScale}
              onChange={(e) =>
                updateStreamer({ overlayScale: e.target.value as OverlayScale })
              }
              className="w-full px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="compact">Compacto (88%)</option>
              <option value="normal">Normal (100%)</option>
              <option value="large">Grande (112%)</option>
            </select>
          </div>
          <div>
            <label htmlFor="obs-pos" className="block text-[11px] text-zinc-400 mb-1">
              Posição na Tela OBS
            </label>
            <select
              id="obs-pos"
              value={streamer.overlayPosition}
              onChange={(e) =>
                updateStreamer({ overlayPosition: e.target.value as OverlayPosition })
              }
              className="w-full px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="top-left">Superior Esquerdo</option>
              <option value="top-right">Superior Direito</option>
              <option value="bottom-left">Inferior Esquerdo</option>
              <option value="bottom-right">Inferior Direito</option>
              <option value="center">Centralizado</option>
            </select>
          </div>
          <div>
            <label htmlFor="obs-layout" className="block text-[11px] text-zinc-400 mb-1">
              Disposição dos Cards
            </label>
            <select
              id="obs-layout"
              value={streamer.overlayLayout}
              onChange={(e) =>
                updateStreamer({ overlayLayout: e.target.value as OverlayLayout })
              }
              className="w-full px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="row">Linha / Flex Horizontal</option>
              <option value="column">Coluna Vertical</option>
              <option value="grid">Grade (Grid Responsivo)</option>
            </select>
          </div>
        </div>

        {/* Seleção de Riders para PV e Equipamentos */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
              <LayoutGrid className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
              Riders Selecionados nos Overlays PV &amp; Equipamentos
            </span>
            <button
              type="button"
              onClick={() => updateStreamer({ selectedCharacterIds: [] })}
              className={`px-2.5 py-1 text-[11px] rounded border ${
                streamer.selectedCharacterIds.length === 0
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                  : 'bg-zinc-900 text-zinc-300 border-white/15 hover:bg-zinc-800'
              }`}
            >
              Todos Ativos ({selectableCharacters.length})
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {selectableCharacters.map((c) => {
              const selected = streamer.selectedCharacterIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleToggleCharacterFilter(c.id)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
                    selected
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white font-semibold'
                      : 'bg-zinc-900 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: c.riderColor || '#D4AF37' }}
                  />
                  <span>{c.riderName || c.civilName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Personagem em Destaque */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
          <label htmlFor="obs-feat" className="text-xs text-zinc-400">
            Rider em Destaque (Overlay de Ficha):
          </label>
          <select
            id="obs-feat"
            value={streamer.featuredCharacterId || ''}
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

      {/* Pré-visualização Ao Vivo dos Novos Overlays */}
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display font-bold text-base text-white flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
            Pré-visualização Ao Vivo dos Overlays (PV &amp; Equipamentos)
          </h4>
          <span className="text-[11px] text-zinc-400">
            Atualização instantânea conforme a mesa e a ficha
          </span>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-300 flex items-center justify-between">
              <span>Preview: Overlay de PV ({streamer.pvBarOrientation})</span>
              <span className={streamer.showPvOverlay ? 'text-emerald-400' : 'text-zinc-500'}>
                {streamer.showPvOverlay ? 'Visível no OBS' : 'Oculto no OBS'}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-zinc-900/90 dgp-grid-bg border border-white/10 overflow-x-auto">
              <ObsPvOverlayWidget
                characters={state.characters}
                settings={streamer}
                isPreview
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-300 flex items-center justify-between">
              <span>Preview: Overlay de Equipamentos (Driver, ID Core &amp; Buckles Equipados)</span>
              <span className={streamer.showEquipmentOverlay ? 'text-emerald-400' : 'text-zinc-500'}>
                {streamer.showEquipmentOverlay ? 'Visível no OBS' : 'Oculto no OBS'}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-zinc-900/90 dgp-grid-bg border border-white/10 overflow-x-auto">
              <ObsEquipmentOverlayWidget
                characters={state.characters}
                buckles={state.buckles}
                settings={streamer}
                isPreview
              />
            </div>
          </div>
        </div>
      </div>

      {/* Disparador de Eventos Visuais */}
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h4 className="font-display font-bold text-base text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
            Disparar Evento Visual Ao Vivo no OBS
          </h4>
          {streamer.activeEvent && (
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

      {/* Gerenciamento de Tokens OBS */}
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-display font-bold text-base text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
              Tokens de Acesso OBS (Somente Leitura)
            </h4>
            <p className="text-xs text-zinc-400">
              Crie, selecione, regenere ou revogue tokens independentes para cada cena do OBS.
            </p>
          </div>
          <form onSubmit={handleCreateToken} className="flex items-center gap-2">
            <input
              type="text"
              value={newTokenLabel}
              onChange={(e) => setNewTokenLabel(e.target.value)}
              placeholder="Rótulo (ex: Overlay Combate)"
              className="px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
            <button
              type="submit"
              disabled={tokenBusy}
              className="px-3 py-1.5 text-xs font-semibold bg-[#D4AF37] hover:bg-[#F5C542] text-black rounded-lg inline-flex items-center gap-1 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Criar Token
            </button>
          </form>
        </div>

        <div className="space-y-2">
          {state.obsTokens.map((tk) => {
            const isActive = tk.is_active === 1;
            const isSelected = chosenToken?.id === tk.id;
            return (
              <div
                key={tk.id}
                className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-[#D4AF37]/10 border-[#D4AF37]/60'
                    : isActive
                      ? 'bg-zinc-900/70 border-white/10'
                      : 'bg-zinc-950 border-red-900/40 opacity-65'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{tk.label}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        isActive
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40'
                          : 'bg-red-950/80 text-red-300 border border-red-500/40'
                      }`}
                    >
                      {isActive ? 'ATIVO' : 'REVOGADO'}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-zinc-400 truncate">
                    Token: {tk.token_value.slice(0, 8)}••••••••{tk.token_value.slice(-4)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isActive && (
                    <button
                      type="button"
                      onClick={() => setSelectedTokenId(tk.id)}
                      className={`px-2.5 py-1 text-[11px] rounded border ${
                        isSelected
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                          : 'bg-zinc-900 text-zinc-200 border-white/15 hover:bg-zinc-800'
                      }`}
                    >
                      {isSelected ? 'Em uso nos links' : 'Usar nos links'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={tokenBusy}
                    onClick={() => handleTokenAction('regenerate', tk.id)}
                    className="px-2.5 py-1 text-[11px] bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-200 rounded inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    Regenerar
                  </button>
                  {isActive && (
                    <button
                      type="button"
                      disabled={tokenBusy}
                      onClick={() => handleTokenAction('revoke', tk.id)}
                      className="px-2.5 py-1 text-[11px] bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-200 rounded inline-flex items-center gap-1"
                    >
                      <ShieldOff className="w-3 h-3" aria-hidden="true" />
                      Revogar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* URLs OBS Browser Source */}
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display font-bold text-base text-white">
            Fontes de Navegador OBS Studio (Browser Source 1920x1080)
          </h4>
          {chosenToken ? (
            <span className="text-[11px] text-[#F5C542]">
              Usando token: <strong>{chosenToken.label}</strong>
            </span>
          ) : (
            <span className="text-[11px] text-red-400">
              Nenhum token ativo — crie ou regenere um token acima.
            </span>
          )}
        </div>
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
                    disabled={!activeTokenValue}
                    onClick={() => copyUrl(item.id)}
                    className="px-3 py-1.5 text-xs bg-[#D4AF37] text-black font-semibold rounded-lg inline-flex items-center gap-1 disabled:opacity-40"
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
                    href={activeTokenValue ? `/obs/${item.id}?token=${encodeURIComponent(activeTokenValue)}` : '#'}
                    target="_blank"
                    rel="noreferrer"
                    aria-disabled={!activeTokenValue}
                    className={`px-3 py-1.5 text-xs rounded-lg inline-flex items-center gap-1 ${
                      activeTokenValue
                        ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                        : 'bg-zinc-900 text-zinc-600 pointer-events-none'
                    }`}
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
