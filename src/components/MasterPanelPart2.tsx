import React, { useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Megaphone,
  Radio,
  ScrollText,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  Wrench,
} from 'lucide-react';
import { apiFetch, type AppStatePayload } from '../lib/api';
import {
  clampNaturalAttribute,
  getCharacterCategoryLabel,
  getCharacterStats,
  resolveCharacterCategory,
} from '../rpg/rules';
import type { Attributes } from '../rpg/types';
import {
  MasterBucklesInventoryTab,
  MasterCharactersTab,
  MasterOverviewTab,
  MasterUsersTab,
  MasterWishesTab,
} from './MasterPanelPart1';
import { StreamerControlPanel } from './StreamerCenter';

/* ================= COMBATE EM TEMPO REAL ================= */
function MasterCombatTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const activeCharacters = state.characters.filter((c) => !c.archived);
  const [title, setTitle] = useState('Combate na Arena DGP');
  const [selectedChars, setSelectedChars] = useState<string[]>(
    activeCharacters.filter((c) => c.status === 'ativo').map((c) => c.id),
  );
  const [selectedEnemies, setSelectedEnemies] = useState<string[]>(
    state.enemies[0] ? [state.enemies[0].id] : [],
  );
  const [customDeltas, setCustomDeltas] = useState<Record<string, number>>({});

  const toggleChar = (id: string) => {
    setSelectedChars((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleStartCombat = async () => {
    await apiFetch('/api/master/combat/start', {
      method: 'POST',
      body: JSON.stringify({
        title,
        characterIds: selectedChars,
        enemyIds: selectedEnemies,
      }),
    });
    await onReload();
  };

  const handleNextTurn = async () => {
    await apiFetch('/api/master/combat/next-turn', { method: 'POST' });
    await onReload();
  };

  const handleAction = async (participantId: string, pvDelta: number, peDelta = 0) => {
    await apiFetch('/api/master/combat/action', {
      method: 'POST',
      body: JSON.stringify({ participantId, pvDelta, peDelta }),
    });
    await onReload();
  };

  const handleEndCombat = async () => {
    await apiFetch('/api/master/combat/end', { method: 'POST' });
    await onReload();
  };

  return (
    <div className="space-y-6">
      {!state.combat.isActive ? (
        <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-5">
          <h3 className="font-display font-bold text-lg text-white">
            Iniciar Novo Combate (Ordem Automática por Agilidade → Mental)
          </h3>
          <div>
            <label htmlFor="cmb-title" className="block text-xs text-zinc-400 mb-1">
              Título do Confronto
            </label>
            <input
              id="cmb-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full max-w-md px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#F5C542]">
                Riders / Personagens Participantes ({activeCharacters.length})
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {activeCharacters.map((c) => {
                  const stats = getCharacterStats(c);
                  return (
                    <label
                      key={c.id}
                      className="flex items-center gap-2.5 p-2.5 bg-zinc-900 border border-white/10 rounded-lg text-xs text-zinc-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedChars.includes(c.id)}
                        onChange={() => toggleChar(c.id)}
                        className="accent-[#D4AF37]"
                      />
                      <span className="truncate">
                        <strong>{c.riderName || c.civilName}</strong> ·{' '}
                        {getCharacterCategoryLabel(
                          resolveCharacterCategory(c),
                          c.customCategoryLabel,
                        )}{' '}
                        · PV {stats.pvMax} · DEF {stats.defense} · AGI{' '}
                        {stats.effectiveAttributes.agilidade}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-red-400">
                Adicionar Jyamatos / GM Riders
              </div>
              <div className="flex flex-wrap gap-1.5">
                {state.enemies.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setSelectedEnemies((prev) => [...prev, e.id])}
                    className="px-2.5 py-1.5 text-xs bg-zinc-900 hover:bg-zinc-800 border border-red-500/30 rounded-lg text-zinc-200"
                  >
                    + {e.name} (PV {e.pvMax})
                  </button>
                ))}
              </div>
              <div className="text-xs text-zinc-400 pt-2">
                Inimigos selecionados ({selectedEnemies.length}):{' '}
                {selectedEnemies
                  .map((id) => state.enemies.find((e) => e.id === id)?.name)
                  .filter(Boolean)
                  .join(', ')}
                {selectedEnemies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedEnemies([])}
                    className="ml-2 text-red-400 underline"
                  >
                    Limpar
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartCombat}
            className="px-5 py-2.5 bg-[#D4AF37] hover:bg-[#F5C542] text-black font-bold text-sm rounded-lg"
          >
            Iniciar Combate na Arena DGP
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-zinc-950 border border-red-500/40 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-red-400 font-semibold">Combate em Andamento</div>
              <h3 className="font-display text-xl font-bold text-white">
                {state.combat.title} · Rodada {state.combat.round}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleNextTurn}
                className="px-4 py-2 text-xs font-bold bg-[#D4AF37] hover:bg-[#F5C542] text-black rounded-lg"
              >
                Avançar Turno (+{state.config.peRecoveryPerTurn} PE)
              </button>
              <button
                type="button"
                onClick={handleEndCombat}
                className="px-4 py-2 text-xs font-semibold bg-red-950 hover:bg-red-900 border border-red-500/40 text-red-200 rounded-lg"
              >
                Encerrar Combate
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5">
            <div className="space-y-3">
              {state.combat.participants.map((p, idx) => {
                const isTurn = idx === state.combat.currentTurnIndex;
                const dmg = customDeltas[p.id] ?? 3;
                return (
                  <div
                    key={p.id}
                    className={`p-4 rounded-xl border space-y-2 ${
                      isTurn
                        ? 'bg-[#D4AF37]/10 border-[#D4AF37]'
                        : 'bg-zinc-950 border-white/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-sm text-white">
                          {p.sourceType === 'enemy' ? p.name : p.riderName || p.name}
                        </span>
                        {(isTurn || p.isEliminated) && (
                          <span
                            className={`text-[11px] font-semibold ${
                              isTurn ? 'text-[#F5C542]' : 'text-red-400'
                            }`}
                          >
                            · {isTurn ? 'TURNO ATUAL' : 'DERROTADO'}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-zinc-300">
                        PV <strong className="text-red-400">{p.pvCurrent}/{p.pvMax}</strong> · PE{' '}
                        <strong className="text-[#F5C542]">{p.peCurrent}/{p.peMax}</strong> · DEF{' '}
                        {p.defense} · AGI {p.attributes.agilidade}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="number"
                        min={1}
                        max={40}
                        aria-label={`Valor de dano ou cura para ${p.name}`}
                        value={dmg}
                        onChange={(e) =>
                          setCustomDeltas((prev) => ({
                            ...prev,
                            [p.id]: Math.max(1, Number(e.target.value)),
                          }))
                        }
                        className="w-16 px-2 py-1 text-xs bg-zinc-900 border border-white/15 rounded text-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleAction(p.id, -dmg, 0)}
                        className="px-2.5 py-1 text-xs bg-red-950/70 hover:bg-red-900 border border-red-500/30 text-red-200 rounded"
                      >
                        Aplicar Dano (-{dmg} PV)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction(p.id, dmg, 0)}
                        className="px-2.5 py-1 text-xs bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-500/30 text-emerald-200 rounded"
                      >
                        Curar (+{dmg} PV)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction(p.id, 0, -2)}
                        className="px-2.5 py-1 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded"
                      >
                        -2 PE
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-2">
              <h4 className="font-display font-bold text-sm text-white">Registro do Combate</h4>
              <div className="space-y-1.5 max-h-96 overflow-y-auto">
                {state.combat.logs.map((l) => (
                  <div key={l.id} className="text-xs border-b border-white/5 pb-1.5">
                    <span className="font-mono text-zinc-500">[R{l.round}]</span>{' '}
                    <strong className="text-[#F5C542]">{l.actorName}:</strong>{' '}
                    <span className="text-zinc-300">{l.message}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= MISSÕES, INIMIGOS, AVISOS, CALENDÁRIO, REGRAS ================= */
function MasterMissionsTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState('Caçada aos Jyamatos');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('Próxima Sessão');
  const [rewards, setRewards] = useState('+100 pts DGP');
  const [scoreReward, setScoreReward] = useState(100);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/master/missions', {
      method: 'POST',
      body: JSON.stringify({
        title,
        type,
        description,
        deadline,
        rewards,
        scoreReward,
        objectives: ['Concluir objetivo principal da rodada'],
        revealedToPlayers: true,
      }),
    });
    setTitle('');
    setDescription('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
      >
        <h3 className="font-display font-bold text-base text-white">Criar Missão DGP</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            placeholder="Título da missão"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <select
            aria-label="Tipo de missão"
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          >
            <option value="Caçada aos Jyamatos">Caçada aos Jyamatos</option>
            <option value="Proteção">Proteção</option>
            <option value="Recuperação">Recuperação</option>
            <option value="Sobrevivência">Sobrevivência</option>
            <option value="Investigação">Investigação</option>
            <option value="Derrota do Chefe">Derrota do Chefe</option>
            <option value="Competição">Competição</option>
          </select>
        </div>
        <textarea
          rows={2}
          required
          placeholder="Descrição e contexto"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
        />
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Prazo"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="text"
            placeholder="Descrição de recompensa"
            value={rewards}
            onChange={(e) => setRewards(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="number"
            placeholder="Pontos DGP"
            value={scoreReward}
            onChange={(e) => setScoreReward(Number(e.target.value))}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg"
        >
          Publicar Missão
        </button>
      </form>

      <div className="space-y-3">
        {state.missions.map((m) => (
          <div
            key={m.id}
            className="bg-zinc-950 border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <div className="font-display font-bold text-sm text-white">{m.title}</div>
              <div className="text-xs text-zinc-400">
                {m.type} · {m.status} · +{m.scoreReward} pts
              </div>
            </div>
            <div className="flex items-center gap-2">
              {m.status !== 'concluida' && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/master/missions/${m.id}/reward`, { method: 'POST' });
                    await onReload();
                  }}
                  className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg"
                >
                  Concluir e Premiar
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/master/missions/${m.id}`, { method: 'DELETE' });
                  await onReload();
                }}
                className="text-xs text-red-400 hover:underline"
              >
                Excluir
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MasterEnemiesTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'Jyamato' | 'Chefe Jyamato' | 'GM Rider' | 'Personalizado'>('Jyamato');
  const [pvMax, setPvMax] = useState(18);
  const [defense, setDefense] = useState(9);
  const [attrs, setAttrs] = useState<Attributes>({ mental: 2, fisico: 3, agilidade: 3, foco: 2 });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/master/enemies', {
      method: 'POST',
      body: JSON.stringify({
        name,
        category,
        pvMax,
        peMax: 5 + attrs.foco * 2,
        defense,
        attributes: attrs,
      }),
    });
    setName('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
      >
        <h3 className="font-display font-bold text-base text-white">
          Criador de Inimigos e Ameaças (Jyamatos / GM Riders)
        </h3>
        <div className="grid sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Nome do inimigo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <select
            aria-label="Categoria do inimigo"
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          >
            <option value="Jyamato">Jyamato</option>
            <option value="Chefe Jyamato">Chefe Jyamato</option>
            <option value="GM Rider">GM Rider</option>
            <option value="Personalizado">Personalizado</option>
          </select>
          <input
            type="number"
            placeholder="PV Máx"
            value={pvMax}
            onChange={(e) => setPvMax(Number(e.target.value))}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
          />
          <input
            type="number"
            placeholder="Defesa"
            value={defense}
            onChange={(e) => setDefense(Number(e.target.value))}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
          />
        </div>
        <div className="grid grid-cols-4 gap-3 max-w-md">
          {(['mental', 'fisico', 'agilidade', 'foco'] as const).map((k) => (
            <div key={k}>
              <label className="block text-[10px] text-zinc-400 capitalize mb-1">{k}</label>
              <input
                type="number"
                min={0}
                max={6}
                value={attrs[k]}
                onChange={(e) =>
                  setAttrs((p) => ({ ...p, [k]: clampNaturalAttribute(Number(e.target.value)) }))
                }
                className="w-full px-2 py-1 text-xs bg-zinc-900 border border-white/15 rounded text-white font-mono"
              />
            </div>
          ))}
        </div>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg"
        >
          Salvar Inimigo
        </button>
      </form>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {state.enemies.map((e) => (
          <div key={e.id} className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-sm text-white">{e.name}</span>
              <span className="text-[11px] text-red-400">{e.category}</span>
            </div>
            <div className="font-mono text-xs text-zinc-300">
              PV {e.pvMax} · DEF {e.defense} · M{e.attributes.mental} F{e.attributes.fisico} A
              {e.attributes.agilidade} Fo{e.attributes.foco}
            </div>
            <div className="text-[11px] text-zinc-400">{e.notes}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MasterContentLogsTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [calTitle, setCalTitle] = useState('');
  const [calDate, setCalDate] = useState('2026-12-20T20:00');
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleContent, setRuleContent] = useState('');

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/master/announcements', {
              method: 'POST',
              body: JSON.stringify({
                title: annTitle,
                content: annContent,
                category: 'Oficial DGP',
                isPinned: true,
              }),
            });
            setAnnTitle('');
            setAnnContent('');
            await onReload();
          }}
          className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
        >
          <h3 className="font-display font-bold text-base text-white">Publicar Aviso Oficial</h3>
          <input
            type="text"
            required
            placeholder="Título do comunicado"
            value={annTitle}
            onChange={(e) => setAnnTitle(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <textarea
            rows={2}
            required
            placeholder="Conteúdo do comunicado"
            value={annContent}
            onChange={(e) => setAnnContent(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg"
          >
            Enviar Comunicado
          </button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/master/calendar', {
              method: 'POST',
              body: JSON.stringify({
                title: calTitle,
                dateIso: new Date(calDate).toISOString(),
                eventType: 'Sessão',
                description: 'Sessão oficial agendada pelo Mestre.',
              }),
            });
            setCalTitle('');
            await onReload();
          }}
          className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
        >
          <h3 className="font-display font-bold text-base text-white">Agendar Sessão / Evento</h3>
          <input
            type="text"
            required
            placeholder="Título da sessão ou prazo"
            value={calTitle}
            onChange={(e) => setCalTitle(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="datetime-local"
            required
            value={calDate}
            onChange={(e) => setCalDate(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold bg-white text-black rounded-lg"
          >
            Agendar no Calendário
          </button>
        </form>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiFetch('/api/master/rules', {
            method: 'POST',
            body: JSON.stringify({
              orderIndex: state.rules.length + 1,
              title: ruleTitle,
              summary: 'Capítulo adicionado pelo Mestre',
              content: ruleContent,
            }),
          });
          setRuleTitle('');
          setRuleContent('');
          await onReload();
        }}
        className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
      >
        <h3 className="font-display font-bold text-base text-white">
          Adicionar Capítulo ao Manual DGP
        </h3>
        <input
          type="text"
          required
          placeholder="Título do capítulo"
          value={ruleTitle}
          onChange={(e) => setRuleTitle(e.target.value)}
          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
        />
        <textarea
          rows={3}
          required
          placeholder="Conteúdo detalhado das regras..."
          value={ruleContent}
          onChange={(e) => setRuleContent(e.target.value)}
          className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
        />
        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg"
        >
          Publicar Capítulo de Regras
        </button>
      </form>

      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-2">
        <h3 className="font-display font-bold text-sm text-white">
          Histórico Administrativo e Auditoria
        </h3>
        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          {state.auditLogs.map((log) => (
            <div key={log.id} className="text-xs text-zinc-300 border-b border-white/5 pb-1">
              <span className="font-mono text-zinc-500">
                {new Date(log.created_at).toLocaleTimeString('pt-BR')}
              </span>{' '}
              <strong className="text-[#F5C542]">{log.actor_name}</strong> · {log.action} ·{' '}
              {log.details}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ================= SHELL DO PAINEL DO MESTRE ================= */
type MasterTab =
  | 'overview'
  | 'users'
  | 'wishes'
  | 'characters'
  | 'buckles'
  | 'missions'
  | 'enemies'
  | 'combat'
  | 'content'
  | 'streamer';

export function MasterPanel({
  state,
  onReload,
  onBackToSpiderPhone,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
  onBackToSpiderPhone: () => void;
}) {
  const [tab, setTab] = useState<MasterTab>('overview');

  const nav: Array<{
    id: MasterTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Visão Geral', icon: Crown },
    { id: 'users', label: 'Contas e Usuários', icon: Users },
    { id: 'wishes', label: 'Desejos Secretos', icon: Sparkles },
    { id: 'characters', label: 'Riders & NPCs', icon: ShieldAlert },
    { id: 'buckles', label: 'Buckles & Inventário', icon: Wrench },
    { id: 'missions', label: 'Missões', icon: ScrollText },
    { id: 'enemies', label: 'Inimigos (Jyamatos)', icon: ShieldAlert },
    { id: 'combat', label: 'Combate em Tempo Real', icon: Swords },
    { id: 'content', label: 'Avisos, Agenda e Regras', icon: Megaphone },
    { id: 'streamer', label: 'Central de Transmissão (OBS)', icon: Radio },
  ];

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <header className="border-b border-white/10 bg-zinc-950/95 px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 p-1 rounded-full bg-black border border-[#D4AF37]/50 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/image_057add12.png"
              alt="Logo DGP"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-display font-bold text-base text-white">
            Painel do Mestre · {state.config.campaignName}
          </span>
        </div>
        <button
          type="button"
          onClick={onBackToSpiderPhone}
          className="px-3.5 py-1.5 text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded-lg text-white inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Voltar ao Spider Phone
        </button>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 lg:px-6 py-6 grid lg:grid-cols-[240px_1fr] gap-6 flex-1">
        <nav aria-label="Menu do Painel do Mestre" className="space-y-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#D4AF37] text-black font-semibold'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <main className="min-w-0">
          {tab === 'overview' && <MasterOverviewTab state={state} onReload={onReload} />}
          {tab === 'users' && <MasterUsersTab state={state} onReload={onReload} />}
          {tab === 'wishes' && <MasterWishesTab state={state} onReload={onReload} />}
          {tab === 'characters' && <MasterCharactersTab state={state} onReload={onReload} />}
          {tab === 'buckles' && <MasterBucklesInventoryTab state={state} onReload={onReload} />}
          {tab === 'missions' && <MasterMissionsTab state={state} onReload={onReload} />}
          {tab === 'enemies' && <MasterEnemiesTab state={state} onReload={onReload} />}
          {tab === 'combat' && <MasterCombatTab state={state} onReload={onReload} />}
          {tab === 'content' && <MasterContentLogsTab state={state} onReload={onReload} />}
          {tab === 'streamer' && <StreamerControlPanel state={state} onReload={onReload} />}
        </main>
      </div>
    </div>
  );
}
