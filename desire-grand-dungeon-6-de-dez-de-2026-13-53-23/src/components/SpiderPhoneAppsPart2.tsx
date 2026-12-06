import React, { useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  Check,
  Dices,
  Image as ImageIcon,
  Lock,
  Plus,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { apiFetch, uploadImageFile, type AppStatePayload } from '../lib/api';
import {
  getAttributeRankLabel,
  getCharacterCategoryLabel,
  getCharacterStats,
  getEffectiveAttributes,
  clampTransformationBonus,
  DIFFICULTY_TABLE,
  isRiderCategory,
  resolveCharacterCategory,
  resolveCharacterEquippedBuckles,
} from '../rpg/rules';
import { getDriverVisualInfo } from '../rpg/driverAssets';
import type { Attributes, Character, DiceRollRecord } from '../rpg/types';
import { AvatarImage, DiamondStat, DriverArtwork } from './DgpVisuals';

/* ================= FICHA DE PERSONAGEM ================= */
export function CharacterSheetApp({
  state,
  myCharacter,
  onReload,
  onSaveIndicator,
  onPlaySfx,
}: {
  state: AppStatePayload;
  myCharacter: Character | null;
  onReload: () => Promise<void>;
  onSaveIndicator: (s: 'saving' | 'saved' | 'error') => void;
  onPlaySfx: (kind: 'click' | 'henshin') => void;
}) {
  const [selectedCharId, setSelectedCharId] = useState<string>(
    myCharacter?.id || state.characters[0]?.id || '',
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFormName, setNewFormName] = useState('');
  const [newFormBonuses, setNewFormBonuses] = useState<Attributes>({
    mental: 0,
    fisico: 1,
    agilidade: 1,
    foco: 0,
  });
  const [error, setError] = useState<string | null>(null);

  const char =
    state.characters.find((c) => c.id === selectedCharId) ||
    myCharacter ||
    state.characters[0];

  if (!char) {
    return (
      <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
        Nenhum personagem registrado ainda.
      </div>
    );
  }

  const canEdit =
    state.user.role === 'mestre' || char.ownerUserId === state.user.id;
  const activeForm = char.forms.find((f) => f.id === char.activeFormId);
  const stats = getCharacterStats(char);
  const effectiveAttrs = stats.effectiveAttributes;
  const derived = {
    pvMax: stats.pvMax,
    peMax: stats.peMax,
    defense: stats.defense,
  };
  const driverVisual = getDriverVisualInfo(char.driver, char.isTransformed, char.driverImageUrl);
  const equippedBuckles = resolveCharacterEquippedBuckles(char, state.buckles);
  const ownedBuckleIds = new Set(
    state.inventory
      .filter((i) => i.characterId === char.id && i.buckleId)
      .map((i) => i.buckleId as string),
  );
  const selectableBuckles =
    state.user.role === 'mestre'
      ? state.buckles
      : state.buckles.filter(
          (b) =>
            ownedBuckleIds.has(b.id) ||
            (activeForm?.equippedBuckleIds || []).includes(b.id),
        );

  const updateChar = async (patch: Record<string, unknown>) => {
    setError(null);
    onSaveIndicator('saving');
    try {
      await apiFetch(`/api/characters/${char.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onSaveIndicator('saved');
      await onReload();
    } catch (err) {
      onSaveIndicator('error');
      setError((err as Error).message);
    }
  };

  const handleToggleHenshin = () => {
    onPlaySfx('henshin');
    const nextTransformed = !char.isTransformed;
    updateChar({
      isTransformed: nextTransformed,
      historyNote: nextTransformed
        ? `Ativou Henshin! (${activeForm?.name || 'Forma Rider'})`
        : 'Retornou à forma civil',
    });
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFormName.trim()) return;
    const formId = `form-${Date.now()}`;
    const updatedForms = [
      ...char.forms,
      {
        id: formId,
        name: newFormName.trim(),
        bonuses: {
          mental: clampTransformationBonus(newFormBonuses.mental),
          fisico: clampTransformationBonus(newFormBonuses.fisico),
          agilidade: clampTransformationBonus(newFormBonuses.agilidade),
          foco: clampTransformationBonus(newFormBonuses.foco),
        },
        equippedBuckleIds: [],
      },
    ];
    await updateChar({
      forms: updatedForms,
      activeFormId: formId,
      isTransformed: true,
      historyNote: `Nova forma registrada: ${newFormName.trim()}`,
    });
    setNewFormName('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="text-xs text-[#D4AF37] font-medium">
            {char.driver} · {char.isTransformed ? 'Forma Rider Ativa' : 'Forma Civil'}
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            {char.isTransformed ? char.riderName : char.civilName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {state.characters.length > 1 && (
            <select
              aria-label="Selecionar Ficha"
              value={char.id}
              onChange={(e) => setSelectedCharId(e.target.value)}
              className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              {state.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.riderName} ({c.civilName})
                </option>
              ))}
            </select>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={handleToggleHenshin}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                char.isTransformed
                  ? 'bg-zinc-800 text-white border border-white/20 hover:bg-zinc-700'
                  : 'bg-[#D4AF37] text-black hover:bg-[#F5C542]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              {char.isTransformed ? 'Reverter para Civil' : 'Henshin! (Transformar)'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-lg">
          {error}
        </div>
      )}

      {/* Visual inspiration from image_123f0ba3.png: PV/PE/DEF + Diamond Attributes + Portrait */}
      <div className="grid lg:grid-cols-[1fr_280px] gap-6 items-start">
        <div className="space-y-5">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-2">
              <div className="text-xs text-zinc-400">PV (Pontos de Vida)</div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-2xl font-bold text-red-400 tabular-nums">
                  {char.pvCurrent}
                  <span className="text-sm text-zinc-500">/{derived.pvMax}</span>
                </span>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Diminuir PV"
                      onClick={() => updateChar({ pvCurrent: char.pvCurrent - 1 })}
                      className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      aria-label="Aumentar PV"
                      onClick={() => updateChar({ pvCurrent: char.pvCurrent + 1 })}
                      className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-2">
              <div className="text-xs text-zinc-400">PE (Energia)</div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-2xl font-bold text-[#F5C542] tabular-nums">
                  {char.peCurrent}
                  <span className="text-sm text-zinc-500">/{derived.peMax}</span>
                </span>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Diminuir PE"
                      onClick={() => updateChar({ peCurrent: char.peCurrent - 1 })}
                      className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold"
                    >
                      -
                    </button>
                    <button
                      type="button"
                      aria-label="Aumentar PE"
                      onClick={() => updateChar({ peCurrent: char.peCurrent + 1 })}
                      className="w-7 h-7 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-2">
              <div className="text-xs text-zinc-400">Defesa (7 + Físico)</div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-2xl font-bold text-white tabular-nums">
                  {derived.defense}
                </span>
                <Shield className="w-5 h-5 text-zinc-400" aria-hidden="true" />
              </div>
            </div>
          </div>

          <div className="bg-zinc-950 border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-base text-white">Atributos</h3>
              <span className="text-xs text-zinc-400">
                {char.isTransformed
                  ? `Com bônus de ${activeForm?.name || 'Forma'} (teto +4/atributo)`
                  : 'Valores Naturais (0 a 6)'}
              </span>
            </div>
            <DiamondStat
              label="Mental"
              value={effectiveAttrs.mental}
              sublabel={getAttributeRankLabel(effectiveAttrs.mental)}
              highlight={char.isTransformed && (activeForm?.bonuses.mental || 0) > 0}
            />
            <DiamondStat
              label="Físico"
              value={effectiveAttrs.fisico}
              sublabel={getAttributeRankLabel(effectiveAttrs.fisico)}
              highlight={char.isTransformed && (activeForm?.bonuses.fisico || 0) > 0}
            />
            <DiamondStat
              label="Agilidade"
              value={effectiveAttrs.agilidade}
              sublabel={getAttributeRankLabel(effectiveAttrs.agilidade)}
              highlight={char.isTransformed && (activeForm?.bonuses.agilidade || 0) > 0}
            />
            <DiamondStat
              label="Foco"
              value={effectiveAttrs.foco}
              sublabel={getAttributeRankLabel(effectiveAttrs.foco)}
              highlight={char.isTransformed && (activeForm?.bonuses.foco || 0) > 0}
            />
          </div>

          {/* Formas Rider */}
          <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-white">
                Formas Rider e Buckles
              </h3>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5C542] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Nova Forma
                </button>
              )}
            </div>

            {showAddForm && (
              <form
                onSubmit={handleCreateForm}
                className="p-3.5 bg-zinc-900 border border-[#D4AF37]/30 rounded-lg space-y-3"
              >
                <input
                  type="text"
                  required
                  value={newFormName}
                  onChange={(e) => setNewFormName(e.target.value)}
                  placeholder="Nome da forma (ex: MagnumBoost)"
                  className="w-full px-3 py-2 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                />
                <div className="grid grid-cols-4 gap-2">
                  {(['mental', 'fisico', 'agilidade', 'foco'] as const).map((k) => (
                    <div key={k}>
                      <label className="block text-[11px] text-zinc-400 capitalize mb-1">
                        {k} (+0..+4)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={4}
                        value={newFormBonuses[k]}
                        onChange={(e) =>
                          setNewFormBonuses((p) => ({
                            ...p,
                            [k]: clampTransformationBonus(Number(e.target.value)),
                          }))
                        }
                        className="w-full px-2 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white font-mono"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#D4AF37] text-black rounded"
                >
                  Salvar Forma
                </button>
              </form>
            )}

            <div className="flex flex-wrap gap-2">
              {char.forms.map((f) => {
                const isSel = f.id === char.activeFormId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateChar({ activeFormId: f.id, isTransformed: true })}
                    className={`px-3 py-2 text-xs rounded-lg border text-left transition-colors ${
                      isSel
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                        : 'bg-zinc-900 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div className="font-semibold">{f.name}</div>
                    <div className="font-mono text-[11px] text-zinc-400">
                      M+{f.bonuses.mental} F+{f.bonuses.fisico} A+{f.bonuses.agilidade} Fo+
                      {f.bonuses.foco}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Equipamentos do Rider: Driver, ID Core e Buckles Equipados */}
          <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-white">
                Equipamentos do Rider (Driver, ID Core e Buckles)
              </h3>
              <span className="text-[11px] text-zinc-400">
                Sincronizado em tempo real com o OBS
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {/* Driver Card */}
              <div className="p-3.5 bg-zinc-900/70 border border-white/10 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{driverVisual.label}</span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded ${
                      char.isTransformed
                        ? 'bg-[#D4AF37]/20 text-[#F5C542] border border-[#D4AF37]/50'
                        : 'bg-zinc-800 text-zinc-300 border border-white/10'
                    }`}
                  >
                    {driverVisual.badge}
                  </span>
                </div>
                <div className="h-24 rounded-lg bg-zinc-950 border border-white/10 flex items-center justify-center overflow-hidden p-2">
                  <DriverArtwork
                    driver={char.driver}
                    isTransformed={char.isTransformed}
                    customDriverImageUrl={char.driverImageUrl}
                    accentColor={char.riderColor || '#D4AF37'}
                  />
                </div>
                {state.user.role === 'mestre' && (
                  <div className="flex items-center gap-2 pt-1">
                    <label className="cursor-pointer px-2.5 py-1 text-[11px] bg-zinc-800 hover:bg-zinc-700 border border-white/15 rounded text-zinc-200 inline-flex items-center gap-1">
                      <Upload className="w-3 h-3 text-[#F5C542]" aria-hidden="true" />
                      Driver Custom
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const url = await uploadImageFile(file);
                            await updateChar({ driverImageUrl: url });
                          } catch (err) {
                            setError((err as Error).message);
                          }
                        }}
                      />
                    </label>
                    {char.driverImageUrl && (
                      <button
                        type="button"
                        onClick={() => updateChar({ driverImageUrl: '' })}
                        className="px-2 py-1 text-[11px] text-red-300 hover:underline"
                      >
                        Usar padrão
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* ID Core Card */}
              <div className="p-3.5 bg-zinc-900/70 border border-white/10 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    ID Core · {char.idCoreSymbol || char.riderMotif || 'DGP'}
                  </span>
                  <span
                    className="w-3 h-3 rounded-full border border-white/30"
                    style={{ backgroundColor: char.riderColor || '#D4AF37' }}
                  />
                </div>
                <div className="h-24 rounded-lg bg-zinc-950 border border-white/10 flex items-center justify-center overflow-hidden p-2">
                  {char.idCoreImageUrl ? (
                    <img
                      src={char.idCoreImageUrl}
                      alt={`ID Core ${char.riderName}`}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div
                      className="w-16 h-16 hex-clip flex items-center justify-center p-[2px]"
                      style={{ backgroundColor: char.riderColor || '#D4AF37' }}
                    >
                      <div className="w-full h-full hex-clip bg-zinc-900 flex flex-col items-center justify-center px-1 text-center">
                        <span className="font-display font-bold text-[11px] text-white leading-tight truncate max-w-full">
                          {char.idCoreSymbol || char.riderMotif || 'DGP'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
                {canEdit && (
                  <div className="flex items-center gap-2 pt-1">
                    <label className="cursor-pointer px-2.5 py-1 text-[11px] bg-zinc-800 hover:bg-zinc-700 border border-white/15 rounded text-zinc-200 inline-flex items-center gap-1">
                      <Upload className="w-3 h-3 text-[#F5C542]" aria-hidden="true" />
                      {char.idCoreImageUrl ? 'Trocar ID Core' : 'Enviar ID Core'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const url = await uploadImageFile(file);
                            await updateChar({ idCoreImageUrl: url });
                          } catch (err) {
                            setError((err as Error).message);
                          }
                        }}
                      />
                    </label>
                    {char.idCoreImageUrl && (
                      <button
                        type="button"
                        onClick={() => updateChar({ idCoreImageUrl: '' })}
                        className="px-2 py-1 text-[11px] text-red-300 hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        Remover
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Buckles atualmente equipados */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-300">
                Buckles Equipados em {activeForm?.name || 'Forma Ativa'} ({equippedBuckles.length})
              </div>
              {equippedBuckles.length === 0 ? (
                <div className="p-3 bg-zinc-900/50 border border-white/10 rounded-lg text-xs text-zinc-500">
                  Nenhum Buckle acoplado no momento.
                </div>
              ) : (
                <div
                  className={`grid gap-2.5 ${
                    equippedBuckles.length === 1 ? 'grid-cols-1' : 'sm:grid-cols-2'
                  }`}
                >
                  {equippedBuckles.map((b, idx) => (
                    <div
                      key={`${b.id}-${idx}`}
                      className="p-2.5 bg-zinc-900 border border-[#D4AF37]/40 rounded-lg flex items-center gap-3"
                    >
                      <div className="w-12 h-12 rounded-lg bg-zinc-950 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                        {b.imageUrl ? (
                          <img
                            src={b.imageUrl}
                            alt={b.name}
                            className="w-full h-full object-contain p-0.5"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-zinc-600" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">{b.name}</div>
                        <div className="text-[11px] text-[#F5C542]">
                          {idx === 0 ? 'Slot Principal' : idx === 1 ? 'Slot Secundário' : b.category}
                        </div>
                      </div>
                      {canEdit && activeForm && (
                        <button
                          type="button"
                          onClick={() => {
                            const updatedForms = char.forms.map((f) =>
                              f.id === activeForm.id
                                ? {
                                    ...f,
                                    equippedBuckleIds: f.equippedBuckleIds.filter((id) => id !== b.id),
                                  }
                                : f,
                            );
                            void updateChar({
                              forms: updatedForms,
                              historyNote: `Desequipou Buckle: ${b.name}`,
                            });
                          }}
                          className="px-2 py-1 text-[11px] text-red-300 hover:bg-red-950/50 border border-red-500/30 rounded"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {canEdit && activeForm && selectableBuckles.length > 0 && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="text-[11px] text-zinc-400">
                    Acoplar / Alternar Buckles disponíveis na forma ativa:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectableBuckles.map((b) => {
                      const isEquipped = activeForm.equippedBuckleIds.includes(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            const nextIds = isEquipped
                              ? activeForm.equippedBuckleIds.filter((id) => id !== b.id)
                              : [...activeForm.equippedBuckleIds, b.id];
                            const updatedForms = char.forms.map((f) =>
                              f.id === activeForm.id
                                ? { ...f, equippedBuckleIds: nextIds }
                                : f,
                            );
                            void updateChar({
                              forms: updatedForms,
                              historyNote: isEquipped
                                ? `Desequipou Buckle: ${b.name}`
                                : `Equipou Buckle: ${b.name}`,
                            });
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-2 transition-colors ${
                            isEquipped
                              ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white font-semibold'
                              : 'bg-zinc-900 border-white/10 text-zinc-300 hover:border-white/30'
                          }`}
                        >
                          {b.imageUrl && (
                            <img
                              src={b.imageUrl}
                              alt=""
                              className="w-4 h-4 object-contain rounded-sm"
                            />
                          )}
                          <span>{b.name}</span>
                          {isEquipped && <Check className="w-3 h-3 text-[#F5C542]" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Habilidades e Técnicas */}
          <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-white">
              Habilidades e Técnicas
            </h3>
            {char.abilities.length === 0 ? (
              <p className="text-xs text-zinc-500">Nenhuma técnica registrada.</p>
            ) : (
              <div className="space-y-2.5">
                {char.abilities.map((ab) => (
                  <div
                    key={ab.id}
                    className="p-3 bg-zinc-900/70 border border-white/10 rounded-lg space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{ab.name}</span>
                      <span className="font-mono text-xs text-[#F5C542]">
                        {ab.actionType} · {ab.peCost} PE · Dano {ab.damage}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400">
                      {ab.category} · Alcance: {ab.range}
                    </div>
                    <p className="text-xs text-zinc-300">{ab.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Coluna Direita: Retrato + Identidade + Sigilo do Desejo + Histórico */}
        <div className="space-y-4">
          <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-3 text-center">
            <AvatarImage
              src={char.isTransformed ? char.riderAvatarUrl || char.civilAvatarUrl : char.civilAvatarUrl}
              alt={char.riderName}
              fallbackText={char.riderName}
              accentColor={char.riderColor}
              className="w-full h-56 rounded-xl mx-auto"
            />
            <div>
              <div className="font-display font-bold text-base text-white">{char.riderName}</div>
              <div className="text-xs text-zinc-400">
                ID Core: {char.idCoreSymbol} ({char.riderMotif})
              </div>
              <div className="font-mono text-xs text-[#F5C542] mt-1">
                Pontuação DGP: {char.score} pts
              </div>
            </div>
          </div>

          <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5C542]">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Cartão de Desejo (Sigilo DGP)
            </div>
            {state.user.role === 'jogador' ? (
              <p className="text-xs text-zinc-400">
                {char.wishSubmitted
                  ? 'Seu desejo foi selado no sistema DGP e permanece confidencial.'
                  : 'Nenhum desejo registrado.'}
              </p>
            ) : (
              <div className="space-y-1.5 text-xs">
                <p className="text-zinc-200 italic">
                  “{char.wish || 'Sem desejo registrado'}”
                </p>
                {char.wishAdminNotes && (
                  <p className="text-[#D4AF37]">Nota do Mestre: {char.wishAdminNotes}</p>
                )}
              </div>
            )}
          </div>

          <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-white">Detalhes & Equipamentos</div>
            <div className="text-xs text-[#D4AF37]">
              Categoria:{' '}
              {getCharacterCategoryLabel(
                resolveCharacterCategory(char),
                char.customCategoryLabel,
              )}
            </div>
            <div className="text-xs text-zinc-400">
              Civil: {char.civilName} ({char.age} anos)
            </div>
            {char.dgpRoleOrTitle && (
              <div className="text-xs text-zinc-300">Função DGP: {char.dgpRoleOrTitle}</div>
            )}
            {char.visualIdentityNotes && (
              <div className="text-xs text-zinc-400">Identidade Visual: {char.visualIdentityNotes}</div>
            )}
            {char.specialInfo && (
              <div className="text-xs text-zinc-300">Informações Especiais: {char.specialInfo}</div>
            )}
            {char.supportedRiderIds && char.supportedRiderIds.length > 0 && (
              <div className="text-xs text-zinc-300">
                Riders Apoiados:{' '}
                {char.supportedRiderIds
                  .map((rid) => state.characters.find((c) => c.id === rid)?.riderName || rid)
                  .join(', ')}
              </div>
            )}
            {char.personality && (
              <div className="text-xs text-zinc-400">Personalidade: {char.personality}</div>
            )}
            <div className="text-xs text-zinc-300 pt-1">
              Equipamentos: {char.equipments.join(', ') || 'Nenhum'}
            </div>
          </div>

          <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-2">
            <div className="text-xs font-semibold text-white">Histórico Recente</div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {char.history.slice(0, 8).map((h) => (
                <div key={h.id} className="text-[11px] text-zinc-400 border-b border-white/5 pb-1">
                  <span className="text-zinc-300">{h.summary}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================= CLASSIFICAÇÃO (DGP WALL - HEXAGONAL HUD) ================= */
export function RankingApp({ state }: { state: AppStatePayload }) {
  const [filterCat, setFilterCat] = useState<'riders' | 'todos'>('riders');

  const riders = [...state.characters]
    .filter((c) => !c.archived)
    .filter((c) => {
      if (filterCat === 'todos') return true;
      const cat = resolveCharacterCategory(c);
      return isRiderCategory(cat);
    })
    .sort((a, b) => {
      if (a.status === 'eliminado' && b.status !== 'eliminado') return 1;
      if (b.status === 'eliminado' && a.status !== 'eliminado') return -1;
      return b.score - a.score;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Classificação Oficial — Desire Grand Prix
          </h2>
          <p className="text-xs text-zinc-400">
            Mural hexagonal de pontuação e status de eliminação dos Riders participantes
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-white/10 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setFilterCat('riders')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              filterCat === 'riders' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Riders
          </button>
          <button
            type="button"
            onClick={() => setFilterCat('todos')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              filterCat === 'todos' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Todos da Campanha
          </button>
        </div>
      </div>

      {riders.length === 0 ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Nenhum participante inscrito nesta visualização até o momento.
        </div>
      ) : (
        <div className="space-y-3">
          {riders.map((r, index) => {
            const isLose = r.status === 'eliminado';
            const cat = resolveCharacterCategory(r);
            const rankBadgeColor =
              index === 0
                ? 'from-amber-300 via-yellow-500 to-amber-700 text-black'
                : index === 1
                  ? 'from-zinc-200 via-zinc-400 to-zinc-600 text-black'
                  : index === 2
                    ? 'from-orange-300 via-amber-700 to-orange-900 text-white'
                    : 'from-zinc-700 via-zinc-800 to-zinc-950 text-zinc-200';
            const accent = isLose ? '#991B1B' : r.riderColor || '#D4AF37';

            return (
              <div
                key={r.id}
                className={`relative overflow-hidden rounded-xl border p-3.5 sm:p-4 transition-all ${
                  isLose
                    ? 'bg-zinc-950/90 border-red-900/50 opacity-80'
                    : 'bg-gradient-to-r from-zinc-950 via-zinc-900/90 to-zinc-950 border-white/15 hover:border-[#D4AF37]/50'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 inset-y-0 w-40 opacity-20"
                  style={{
                    background: `linear-gradient(120deg, transparent 20%, ${accent} 100%)`,
                  }}
                />
                <div className="relative z-10 flex items-center gap-3 sm:gap-4">
                  {/* Hexagonal Rank Emblem modeled after image_d95d0685.png */}
                  <div
                    className={`w-11 h-11 hex-clip bg-gradient-to-b ${rankBadgeColor} flex items-center justify-center font-display font-black text-base shrink-0 shadow-lg`}
                  >
                    {index + 1}
                  </div>

                  {/* Hexagonal ID Core Portrait */}
                  <div
                    className="w-14 h-14 hex-clip flex items-center justify-center shrink-0 p-[2px]"
                    style={{ backgroundColor: accent }}
                  >
                    <AvatarImage
                      src={r.riderAvatarUrl || r.civilAvatarUrl}
                      alt={r.riderName || r.civilName}
                      fallbackText={r.idCoreSymbol || r.riderName || r.civilName}
                      accentColor={r.riderColor}
                      className="w-full h-full hex-clip border-0"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-bold text-base sm:text-lg text-white truncate">
                        {r.riderName || r.civilName}
                      </h3>
                      <span className="text-[11px] text-zinc-400">
                        {getCharacterCategoryLabel(cat, r.customCategoryLabel)}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 truncate">
                      {r.civilName} · {r.driver}
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-0.5">
                    <div
                      className={`font-mono text-xs font-bold tracking-wider ${
                        isLose
                          ? 'text-red-500'
                          : r.status === 'inativo'
                            ? 'text-zinc-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {isLose ? 'LOSE · ELIMINADO' : r.status === 'inativo' ? 'STAFF / INATIVO' : 'ATIVO'}
                    </div>
                    <div className="font-mono text-base sm:text-lg font-bold text-[#F5C542] tabular-nums">
                      {r.score} pts
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================= DADOS (ROLAGEM E HISTÓRICO) ================= */
export function DiceRollerApp({
  state,
  myCharacter,
  onReload,
  onPlaySfx,
}: {
  state: AppStatePayload;
  myCharacter: Character | null;
  onReload: () => Promise<void>;
  onPlaySfx: (kind: 'dice') => void;
}) {
  const [dieType, setDieType] = useState<number>(12);
  const [count, setCount] = useState<number>(1);
  const [modifier, setModifier] = useState<number>(0);
  const [label, setLabel] = useState<string>('Teste D12');
  const [shareChannelId, setShareChannelId] = useState<string>(
    state.channels[0]?.id || '',
  );
  const [lastRoll, setLastRoll] = useState<DiceRollRecord | null>(
    state.diceRolls[0] || null,
  );
  const [rolling, setRolling] = useState(false);

  const effectiveAttrs = myCharacter
    ? getEffectiveAttributes(
        myCharacter.civilAttributes,
        myCharacter.isTransformed,
        myCharacter.forms.find((f) => f.id === myCharacter.activeFormId),
      )
    : null;

  const handleRoll = async (sendToChat = false) => {
    onPlaySfx('dice');
    setRolling(true);
    try {
      const res = await apiFetch<{ roll: DiceRollRecord }>('/api/dice/roll', {
        method: 'POST',
        body: JSON.stringify({
          dieType,
          count,
          modifier,
          label,
          shareChannelId: sendToChat ? shareChannelId : undefined,
        }),
      });
      setLastRoll(res.roll);
      await onReload();
    } finally {
      setRolling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 pb-4">
        <h2 className="font-display text-2xl font-bold text-white">Rolagem de Dados DGP</h2>
        <p className="text-xs text-zinc-400">
          Sistema oficial baseado em 1d12 + Atributo · Rolagem criptográfica no servidor
        </p>
      </div>

      <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6">
        <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-5">
          <div>
            <div className="text-xs text-zinc-400 mb-2">Selecione o Dado</div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {[12, 4, 6, 8, 10, 20, 100].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDieType(d)}
                  className={`py-2.5 text-sm font-mono font-bold rounded-lg border transition-colors ${
                    dieType === d
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : d === 12
                        ? 'bg-zinc-900 text-[#F5C542] border-[#D4AF37]/40 hover:bg-zinc-800'
                        : 'bg-zinc-900 text-zinc-300 border-white/10 hover:bg-zinc-800'
                  }`}
                >
                  D{d}
                </button>
              ))}
            </div>
          </div>

          {effectiveAttrs && (
            <div>
              <div className="text-xs text-zinc-400 mb-2">
                Aplicar Atributo da Ficha ({myCharacter?.isTransformed ? 'Rider' : 'Civil'})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['Mental', effectiveAttrs.mental],
                    ['Físico', effectiveAttrs.fisico],
                    ['Agilidade', effectiveAttrs.agilidade],
                    ['Foco', effectiveAttrs.foco],
                  ] as const
                ).map(([attrName, val]) => (
                  <button
                    key={attrName}
                    type="button"
                    onClick={() => {
                      setDieType(12);
                      setCount(1);
                      setModifier(val);
                      setLabel(`Teste de ${attrName}`);
                    }}
                    className="px-3 py-2 text-xs bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded-lg text-zinc-200 flex items-center justify-between"
                  >
                    <span>{attrName}</span>
                    <span className="font-mono font-bold text-[#F5C542]">+{val}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="dice-count" className="block text-xs text-zinc-400 mb-1">
                Quantidade
              </label>
              <input
                id="dice-count"
                type="number"
                min={1}
                max={10}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(10, Number(e.target.value))))}
                className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="dice-mod" className="block text-xs text-zinc-400 mb-1">
                Modificador
              </label>
              <input
                id="dice-mod"
                type="number"
                min={-20}
                max={50}
                value={modifier}
                onChange={(e) => setModifier(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="dice-lbl" className="block text-xs text-zinc-400 mb-1">
                Motivo do Teste
              </label>
              <input
                id="dice-lbl"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={rolling}
              onClick={() => handleRoll(false)}
              className="flex-1 py-3 px-4 bg-[#D4AF37] hover:bg-[#F5C542] text-black font-bold text-sm rounded-lg inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Dices className="w-4 h-4" aria-hidden="true" />
              {rolling ? 'Rolando...' : `Rolar ${count}d${dieType}${modifier >= 0 ? `+${modifier}` : modifier}`}
            </button>
            <button
              type="button"
              disabled={rolling || !shareChannelId}
              onClick={() => handleRoll(true)}
              className="py-3 px-4 bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-white font-semibold text-sm rounded-lg inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Rolar e Enviar ao Chat
            </button>
          </div>

          {lastRoll && (
            <div className="p-4 bg-zinc-900 border border-[#D4AF37]/40 rounded-xl flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-zinc-400">{lastRoll.label}</div>
                <div className="text-xs text-zinc-300 mt-1 font-mono">
                  Dados: [{lastRoll.results.join(', ')}] · Mod: {lastRoll.modifier}
                </div>
                {lastRoll.isCriticalHit && (
                  <div className="text-xs font-bold text-emerald-400 mt-1">
                    ACERTO CRÍTICO (12 Natural)
                  </div>
                )}
                {lastRoll.isCriticalMiss && (
                  <div className="text-xs font-bold text-red-400 mt-1">
                    ERRO CRÍTICO (1 Natural)
                  </div>
                )}
              </div>
              <div className="font-mono text-4xl font-bold text-[#F5C542] tabular-nums">
                {lastRoll.total}
              </div>
            </div>
          )}

          <div className="text-[11px] text-zinc-500 flex flex-wrap gap-3 border-t border-white/10 pt-3">
            {DIFFICULTY_TABLE.map((d) => (
              <span key={d.label}>
                {d.label}: <strong className="text-zinc-300 font-mono">{d.value}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-white">Histórico de Rolagens</h3>
            {state.channels.length > 0 && (
              <select
                aria-label="Canal para envio"
                value={shareChannelId}
                onChange={(e) => setShareChannelId(e.target.value)}
                className="px-2 py-1 text-xs bg-zinc-900 border border-white/15 rounded text-zinc-300"
              >
                {state.channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="space-y-2 max-h-[380px] overflow-y-auto">
            {state.diceRolls.map((r) => (
              <div
                key={r.id}
                className="p-3 bg-zinc-900/60 border border-white/10 rounded-lg flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{r.rollerName}</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {r.label} · {r.count}d{r.dieType} [{r.results.join(',')}] {r.modifier >= 0 ? `+${r.modifier}` : r.modifier}
                  </div>
                </div>
                <span className="font-mono text-lg font-bold text-[#F5C542] tabular-nums">
                  {r.total}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================= CALENDÁRIO ================= */
export function CalendarApp({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const handleRsvp = async (eventId: string, status: 'confirmado' | 'talvez' | 'ausente') => {
    await apiFetch(`/api/calendar/${eventId}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await onReload();
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-white/10 pb-4">
        <h2 className="font-display text-2xl font-bold text-white">Calendário da Campanha</h2>
        <p className="text-xs text-zinc-400">
          Sessões agendadas, prazos de missão e confirmação de presença
        </p>
      </div>

      {state.calendarEvents.length === 0 ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Nenhum evento agendado no momento.
        </div>
      ) : (
        <div className="space-y-3">
          {state.calendarEvents.map((ev) => {
            const myRsvp = ev.rsvps[state.user.id];
            const confirmedCount = Object.values(ev.rsvps).filter((v) => v === 'confirmado').length;
            return (
              <div
                key={ev.id}
                className="bg-zinc-950 border border-white/10 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="text-xs text-[#D4AF37] font-medium flex items-center gap-2">
                    <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{ev.eventType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {new Date(ev.dateIso).toLocaleString('pt-BR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-base text-white">{ev.title}</h3>
                  <p className="text-xs text-zinc-400">{ev.description}</p>
                  <div className="text-xs text-zinc-400 pt-1">
                    Confirmados: <strong className="text-white font-mono">{confirmedCount}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['confirmado', 'talvez', 'ausente'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleRsvp(ev.id, st)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        myRsvp === st
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                          : 'bg-zinc-900 text-zinc-300 border-white/10 hover:bg-zinc-800'
                      }`}
                    >
                      {st === 'confirmado' ? 'Confirmar' : st === 'talvez' ? 'Talvez' : 'Ausente'}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================= NOTIFICAÇÕES ================= */
export function NotificationsApp({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const handleMarkAll = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await onReload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Notificações DGP</h2>
          <p className="text-xs text-zinc-400">
            Alertas de mensagens, missões, itens entregues e comunicados
          </p>
        </div>
        <button
          type="button"
          onClick={handleMarkAll}
          className="px-4 py-2 text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-200 rounded-lg"
        >
          Marcar Todas como Lidas
        </button>
      </div>

      {state.notifications.length === 0 ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Nenhuma notificação registrada.
        </div>
      ) : (
        <div className="space-y-2.5">
          {state.notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                n.isRead
                  ? 'bg-zinc-950/60 border-white/10 text-zinc-400'
                  : 'bg-zinc-900 border-[#D4AF37]/40 text-white'
              }`}
            >
              <Bell
                className={`w-4 h-4 mt-0.5 shrink-0 ${n.isRead ? 'text-zinc-500' : 'text-[#F5C542]'}`}
                aria-hidden="true"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{n.title}</span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {new Date(n.createdAt).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-xs text-zinc-300 mt-1">{n.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================= LIVE COMBAT BANNER FOR PLAYERS ================= */
export function LiveCombatBanner({ state }: { state: AppStatePayload }) {
  if (!state.combat.isActive) return null;
  const active = state.combat.participants[state.combat.currentTurnIndex];

  return (
    <div className="bg-zinc-950 border border-red-500/40 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Swords className="w-4 h-4 text-red-400" aria-hidden="true" />
          <span>{state.combat.title}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[#F5C542]">Rodada {state.combat.round}</span>
        </div>
        {active && (
          <div className="text-xs text-zinc-200">
            Turno Atual:{' '}
            <strong className="text-[#F5C542]">
              {active.sourceType === 'enemy' ? active.name : active.riderName || active.name}
            </strong>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {state.combat.participants.map((p, idx) => {
          const isTurn = idx === state.combat.currentTurnIndex;
          return (
            <div
              key={p.id}
              className={`px-3 py-2 rounded-lg border text-xs ${
                isTurn
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                  : p.isEliminated
                    ? 'bg-red-950/30 border-red-900/40 text-zinc-500 line-through'
                    : 'bg-zinc-900 border-white/10 text-zinc-300'
              }`}
            >
              <div className="font-semibold">
                {p.sourceType === 'enemy' ? p.name : p.riderName || p.name}
              </div>
              <div className="font-mono text-[11px] text-zinc-400">
                PV {p.pvCurrent}/{p.pvMax} · PE {p.peCurrent}/{p.peMax} · DEF {p.defense}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminWishesView({ state }: { state: AppStatePayload }) {
  const riders = state.characters.filter((c) => c.wishSubmitted || c.wish);
  return (
    <div className="space-y-4">
      <div className="border-b border-white/10 pb-4">
        <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#F5C542]" aria-hidden="true" />
          Desejos Registrados no DGP (Acesso Administrativo)
        </h2>
        <p className="text-xs text-zinc-400">
          Visão exclusiva de leitura para Administradores e Game Master
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        {riders.map((r) => (
          <div key={r.id} className="bg-zinc-950 border border-[#D4AF37]/30 rounded-xl p-5 space-y-2">
            <div className="font-display font-bold text-base text-white">{r.riderName}</div>
            <div className="text-xs text-zinc-400">Civil: {r.civilName}</div>
            <p className="text-sm text-[#F5C542] italic pt-2 border-t border-white/10">
              “{r.wish || 'Sigilo protegido'}”
            </p>
            {r.wishAdminNotes && (
              <div className="text-xs text-zinc-400">Anotação do Mestre: {r.wishAdminNotes}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
