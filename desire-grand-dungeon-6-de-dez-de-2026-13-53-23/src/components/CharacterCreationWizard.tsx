import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Dices,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, uploadImageFile } from '../lib/api';
import { OFFICIAL_DGP_EMBLEM_URL } from '../rpg/driverAssets';
import {
  calculateDerivedStats,
  CHARACTER_CATEGORY_LABELS,
  clampNaturalAttribute,
  clampTransformationBonus,
  convertD6ToInitialAttribute,
  getAllowedDriversForRole,
  getAttributeRankLabel,
  isRiderCategory,
  resolveCharacterCategory,
} from '../rpg/rules';
import type {
  Ability,
  AbilityCategory,
  ActionType,
  Attributes,
  BuckleItem,
  Character,
  CharacterCategory,
  CharacterCombatOverrides,
  DriverType,
  RiderForm,
  UserRole,
} from '../rpg/types';
import { AvatarImage, DgpCornerFrame } from './DgpVisuals';

interface CharacterCreationWizardProps {
  mode?: 'player' | 'master';
  embedded?: boolean;
  userRole: UserRole;
  userDisplayName: string;
  existingCharacter?: Character | null;
  availableCharacters?: Character[];
  availableBuckles?: BuckleItem[];
  onCharacterReady: (char: Character) => Promise<void> | void;
  onCancel?: () => void;
  onAutoSaveStatus?: (s: 'saving' | 'saved' | 'error') => void;
}

const MASTER_CATEGORIES: Array<{ id: CharacterCategory; label: string; hint: string }> = [
  { id: 'rider_npc', label: 'Rider NPC', hint: 'Competidor Rider controlado pelo Mestre' },
  { id: 'supporter', label: 'Supporter', hint: 'Patrocinador ou aliado vinculado a Riders' },
  { id: 'admin_dgp', label: 'Administrador do DGP', hint: 'Staff narrativo do DGP (sem conta de login)' },
  { id: 'npc_comum', label: 'NPC Comum', hint: 'Civil, testemunha ou aliado sem Driver' },
  { id: 'jyamato', label: 'Jyamato', hint: 'Criatura / Monstro ou Chefe Jyamato' },
  { id: 'inimigo', label: 'Inimigo', hint: 'Ameaça hostil ou mercenário da campanha' },
  { id: 'personalizado', label: 'Personalizado', hint: 'Categoria customizada para a campanha' },
];

export function CharacterCreationWizard({
  mode = 'player',
  embedded = false,
  userRole,
  userDisplayName,
  existingCharacter = null,
  availableCharacters = [],
  availableBuckles = [],
  onCharacterReady,
  onCancel,
  onAutoSaveStatus,
}: CharacterCreationWizardProps) {
  const isMasterMode = mode === 'master' && userRole === 'mestre';
  const isEditingExisting = Boolean(isMasterMode && existingCharacter);
  const allowedDrivers = getAllowedDriversForRole(userRole);

  const initialCategory: CharacterCategory = existingCharacter
    ? resolveCharacterCategory(existingCharacter)
    : isMasterMode
      ? 'rider_npc'
      : 'jogador';

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 'desire_card'>(
    !isMasterMode && existingCharacter && !existingCharacter.wishSubmitted ? 'desire_card' : 1,
  );

  // Category (Master)
  const [category, setCategory] = useState<CharacterCategory>(initialCategory);
  const [customCategoryLabel, setCustomCategoryLabel] = useState(
    existingCharacter?.customCategoryLabel || '',
  );

  // Step 1: Civil / Identity
  const [name, setName] = useState(
    existingCharacter?.name || (isMasterMode ? '' : userDisplayName),
  );
  const [civilName, setCivilName] = useState(
    existingCharacter?.civilName || (isMasterMode ? '' : userDisplayName),
  );
  const [age, setAge] = useState(existingCharacter?.age ?? 21);
  const [description, setDescription] = useState(existingCharacter?.description || '');
  const [personality, setPersonality] = useState(existingCharacter?.personality || '');
  const [backstory, setBackstory] = useState(existingCharacter?.backstory || '');
  const [civilAvatarUrl, setCivilAvatarUrl] = useState(existingCharacter?.civilAvatarUrl || '');

  // Category-specific narrative fields (Supporter / Admin DGP / Custom)
  const [dgpRoleOrTitle, setDgpRoleOrTitle] = useState(existingCharacter?.dgpRoleOrTitle || '');
  const [visualIdentityNotes, setVisualIdentityNotes] = useState(
    existingCharacter?.visualIdentityNotes || '',
  );
  const [specialInfo, setSpecialInfo] = useState(existingCharacter?.specialInfo || '');
  const [supportedRiderIds, setSupportedRiderIds] = useState<string[]>(
    existingCharacter?.supportedRiderIds || [],
  );

  // Step 2: Rider / Combat Alias
  const [riderName, setRiderName] = useState(existingCharacter?.riderName || '');
  const [riderMotif, setRiderMotif] = useState(existingCharacter?.riderMotif || 'Raposa');
  const [riderColor, setRiderColor] = useState(existingCharacter?.riderColor || '#D4AF37');
  const [idCoreSymbol, setIdCoreSymbol] = useState(existingCharacter?.idCoreSymbol || '');
  const [idCoreImageUrl, setIdCoreImageUrl] = useState(existingCharacter?.idCoreImageUrl || '');
  const [riderAvatarUrl, setRiderAvatarUrl] = useState(existingCharacter?.riderAvatarUrl || '');

  // Step 3: Attributes & Combat Overrides
  const [attributes, setAttributes] = useState<Attributes>(
    existingCharacter?.civilAttributes || {
      mental: 2,
      fisico: 2,
      agilidade: 2,
      foco: 2,
    },
  );
  const [rolledPool, setRolledPool] = useState<number[] | null>(null);
  const [useCustomCombatStats, setUseCustomCombatStats] = useState(
    Boolean(
      existingCharacter?.combatOverrides?.pvMax !== undefined ||
        existingCharacter?.combatOverrides?.peMax !== undefined ||
        existingCharacter?.combatOverrides?.defense !== undefined,
    ),
  );
  const [combatOverrides, setCombatOverrides] = useState<CharacterCombatOverrides>(
    existingCharacter?.combatOverrides || {},
  );
  const [status, setStatus] = useState<'ativo' | 'inativo' | 'eliminado'>(
    existingCharacter?.status || 'ativo',
  );
  const [score, setScore] = useState<number>(existingCharacter?.score ?? 0);

  // Step 4: Driver, Forms, Abilities, Equipment, Master Notes
  const [driver, setDriver] = useState<DriverType | 'Sem Driver'>(
    existingCharacter?.driver || allowedDrivers[0],
  );
  const [riderKickName, setRiderKickName] = useState('Rider Kick');
  const [riderKickDesc, setRiderKickDesc] = useState(
    'Golpe finalizador aéreo com concentração total da energia do Driver.',
  );

  const [forms, setForms] = useState<RiderForm[]>(
    existingCharacter?.forms && existingCharacter.forms.length > 0
      ? existingCharacter.forms
      : [
          {
            id: 'form-entry',
            name: 'Entry Form',
            bonuses: { mental: 0, fisico: 0, agilidade: 0, foco: 0 },
            equippedBuckleIds: [],
            notes: 'Forma inicial.',
          },
        ],
  );
  const [abilities, setAbilities] = useState<Ability[]>(existingCharacter?.abilities || []);
  const [equipmentsText, setEquipmentsText] = useState(
    (existingCharacter?.equipments || []).join(', '),
  );
  const [npcWish, setNpcWish] = useState(existingCharacter?.wish || '');
  const [wishAdminNotes, setWishAdminNotes] = useState(existingCharacter?.wishAdminNotes || '');
  const [secretMasterNotes, setSecretMasterNotes] = useState(
    existingCharacter?.secretMasterNotes || '',
  );

  // Quick add ability form (Master mode)
  const [newAbName, setNewAbName] = useState('');
  const [newAbCat, setNewAbCat] = useState<AbilityCategory>('Técnica de Combate');
  const [newAbAction, setNewAbAction] = useState<ActionType>('Principal');
  const [newAbPe, setNewAbPe] = useState(1);
  const [newAbDamage, setNewAbDamage] = useState(4);
  const [newAbRange, setNewAbRange] = useState('Perto');
  const [newAbAttr, setNewAbAttr] = useState<keyof Attributes | 'none'>('fisico');
  const [newAbDesc, setNewAbDesc] = useState('');

  // Quick add form (Master mode)
  const [newFormName, setNewFormName] = useState('');
  const [newFormBonuses, setNewFormBonuses] = useState<Attributes>({
    mental: 0,
    fisico: 2,
    agilidade: 1,
    foco: 0,
  });

  // Desire Card (Player post-creation)
  const [createdCharacter, setCreatedCharacter] = useState<Character | null>(existingCharacter);
  const [wishText, setWishText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [autoSaveLabel, setAutoSaveLabel] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const firstRenderRef = useRef(true);
  const derived = calculateDerivedStats(attributes);

  const effectivePvMax =
    useCustomCombatStats && combatOverrides.pvMax ? combatOverrides.pvMax : derived.pvMax;
  const effectivePeMax =
    useCustomCombatStats && combatOverrides.peMax !== undefined
      ? combatOverrides.peMax
      : derived.peMax;
  const effectiveDef =
    useCustomCombatStats && combatOverrides.defense ? combatOverrides.defense : derived.defense;

  const availableRidersForSupport = useMemo(
    () =>
      availableCharacters.filter((c) => {
        if (existingCharacter && c.id === existingCharacter.id) return false;
        const cat = resolveCharacterCategory(c);
        return isRiderCategory(cat);
      }),
    [availableCharacters, existingCharacter],
  );

  // When Master changes category on a brand-new character, apply sensible defaults
  const handleSelectCategory = (nextCat: CharacterCategory) => {
    setCategory(nextCat);
    if (!isEditingExisting) {
      if (nextCat === 'rider_npc') {
        setDriver('Desire Driver');
        setStatus('ativo');
        if (!riderMotif) setRiderMotif('Raposa');
      } else if (nextCat === 'supporter' || nextCat === 'npc_comum') {
        setDriver('Sem Driver');
        setStatus('inativo');
      } else if (nextCat === 'admin_dgp') {
        setDriver('Vision Driver');
        setStatus('inativo');
      } else if (nextCat === 'jyamato' || nextCat === 'inimigo') {
        setDriver('Sem Driver');
        setStatus('ativo');
        setRiderColor('#DC2626');
      }
    }
  };

  const buildMasterPayload = () => {
    const cleanCivil = civilName.trim() || name.trim() || riderName.trim() || 'Personagem DGP';
    const cleanRider = riderName.trim() || cleanCivil;
    const equipments = equipmentsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const overridesToSave: CharacterCombatOverrides | undefined = (() => {
      const ov: CharacterCombatOverrides = {
        ...(useCustomCombatStats && combatOverrides.pvMax ? { pvMax: combatOverrides.pvMax } : {}),
        ...(useCustomCombatStats && combatOverrides.peMax !== undefined
          ? { peMax: combatOverrides.peMax }
          : {}),
        ...(useCustomCombatStats && combatOverrides.defense
          ? { defense: combatOverrides.defense }
          : {}),
        ...(combatOverrides.damageNote?.trim()
          ? { damageNote: combatOverrides.damageNote.trim() }
          : {}),
        ...(combatOverrides.rewards?.trim() ? { rewards: combatOverrides.rewards.trim() } : {}),
      };
      return Object.keys(ov).length > 0 ? ov : undefined;
    })();

    return {
      category,
      customCategoryLabel: category === 'personalizado' ? customCategoryLabel.trim() : undefined,
      isNpc: category !== 'jogador',
      isRiderNpc: category === 'rider_npc',
      name: name.trim() || cleanCivil,
      civilName: cleanCivil,
      age,
      description: description.trim(),
      personality: personality.trim(),
      backstory: backstory.trim(),
      civilAvatarUrl,
      riderName: cleanRider,
      riderMotif: riderMotif.trim() || CHARACTER_CATEGORY_LABELS[category],
      riderColor,
      idCoreSymbol: idCoreSymbol.trim() || riderMotif.trim() || 'DGP',
      idCoreImageUrl: idCoreImageUrl.trim() || undefined,
      riderAvatarUrl,
      civilAttributes: attributes,
      driver,
      status,
      score,
      forms,
      abilities,
      equipments,
      dgpRoleOrTitle: dgpRoleOrTitle.trim() || undefined,
      visualIdentityNotes: visualIdentityNotes.trim() || undefined,
      specialInfo: specialInfo.trim() || undefined,
      supportedRiderIds: category === 'supporter' ? supportedRiderIds : undefined,
      combatOverrides: overridesToSave,
      wish: npcWish.trim() || undefined,
      wishAdminNotes: wishAdminNotes.trim(),
      secretMasterNotes: secretMasterNotes.trim(),
    };
  };

  // Debounced auto-save when Master edits an existing character
  useEffect(() => {
    if (!isEditingExisting || !existingCharacter) return;
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      setAutoSaveLabel('saving');
      onAutoSaveStatus?.('saving');
      try {
        await apiFetch(`/api/characters/${existingCharacter.id}`, {
          method: 'PATCH',
          body: JSON.stringify(buildMasterPayload()),
        });
        setAutoSaveLabel('saved');
        onAutoSaveStatus?.('saved');
      } catch {
        setAutoSaveLabel('error');
        onAutoSaveStatus?.('error');
      }
    }, 800);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    category,
    customCategoryLabel,
    name,
    civilName,
    age,
    description,
    personality,
    backstory,
    civilAvatarUrl,
    dgpRoleOrTitle,
    visualIdentityNotes,
    specialInfo,
    supportedRiderIds,
    riderName,
    riderMotif,
    riderColor,
    idCoreSymbol,
    idCoreImageUrl,
    riderAvatarUrl,
    attributes,
    useCustomCombatStats,
    combatOverrides,
    status,
    score,
    driver,
    forms,
    abilities,
    equipmentsText,
    npcWish,
    wishAdminNotes,
    secretMasterNotes,
  ]);

  const handleRollInitialAttributes = () => {
    const rolls = Array.from({ length: 4 }, () => {
      const d6 = Math.floor(Math.random() * 6) + 1;
      return convertD6ToInitialAttribute(d6);
    });
    setRolledPool(rolls);
    setAttributes({
      mental: rolls[0],
      fisico: rolls[1],
      agilidade: rolls[2],
      foco: rolls[3],
    });
  };

  const handleUploadImage = async (file: File | undefined, setter: (val: string) => void) => {
    if (!file) return;
    setError(null);
    try {
      const url = await uploadImageFile(file);
      setter(url);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddMasterAbility = () => {
    if (!newAbName.trim()) return;
    const ab: Ability = {
      id: `ab-${Date.now()}`,
      name: newAbName.trim(),
      category: newAbCat,
      actionType: newAbAction,
      peCost: Math.max(0, newAbPe),
      damage: Math.max(0, newAbDamage),
      range: newAbRange.trim() || 'Perto',
      testAttribute: newAbAttr,
      description: newAbDesc.trim() || 'Técnica / ataque registrado.',
    };
    setAbilities((prev) => [...prev, ab]);
    setNewAbName('');
    setNewAbDesc('');
  };

  const handleAddMasterForm = () => {
    if (!newFormName.trim()) return;
    const f: RiderForm = {
      id: `form-${Date.now()}`,
      name: newFormName.trim(),
      bonuses: {
        mental: clampTransformationBonus(newFormBonuses.mental),
        fisico: clampTransformationBonus(newFormBonuses.fisico),
        agilidade: clampTransformationBonus(newFormBonuses.agilidade),
        foco: clampTransformationBonus(newFormBonuses.foco),
      },
      equippedBuckleIds: [],
    };
    setForms((prev) => [...prev, f]);
    setNewFormName('');
  };

  const handleSaveMasterCharacter = async () => {
    setError(null);
    const payload = buildMasterPayload();
    if (!payload.civilName.trim()) {
      setError('Informe ao menos o Nome do personagem.');
      return;
    }
    setBusy(true);
    try {
      const res = existingCharacter
        ? await apiFetch<{ character: Character }>(`/api/characters/${existingCharacter.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ character: Character }>('/api/characters', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      await onCharacterReady(res.character);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePlayerCharacter = async () => {
    setError(null);
    if (!civilName.trim() || !riderName.trim()) {
      setError('Preencha o Nome Civil e a Identidade Rider antes de prosseguir.');
      return;
    }
    setBusy(true);
    try {
      const riderKickAbility: Ability = {
        id: 'ab-rider-kick',
        name: riderKickName.trim() || 'Rider Kick',
        category: 'Técnica de Combate',
        actionType: 'Principal',
        peCost: 2,
        damage: 6,
        range: 'Perto',
        testAttribute: 'fisico',
        description: riderKickDesc.trim(),
        isRiderKick: true,
      };

      const res = await apiFetch<{ character: Character }>('/api/characters', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim() || civilName.trim(),
          civilName: civilName.trim(),
          age,
          description: description.trim(),
          personality: personality.trim(),
          backstory: backstory.trim(),
          civilAvatarUrl,
          riderName: riderName.trim(),
          riderMotif: riderMotif.trim() || 'Raposa',
          riderColor,
          idCoreSymbol: idCoreSymbol.trim() || riderMotif.trim() || 'DGP',
          idCoreImageUrl: idCoreImageUrl.trim() || undefined,
          riderAvatarUrl,
          civilAttributes: attributes,
          driver,
          abilities: [riderKickAbility],
          equipments: [driver, 'Spider Phone'],
        }),
      });
      setCreatedCharacter(res.character);
      setStep('desire_card');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDesireCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdCharacter) return;
    setError(null);
    if (wishText.trim().length < 3) {
      setError('Escreva o desejo do seu personagem no Cartão de Desejo.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ character: Character }>(
        `/api/characters/${createdCharacter.id}/wish`,
        {
          method: 'POST',
          body: JSON.stringify({ wish: wishText.trim() }),
        },
      );
      await onCharacterReady(res.character);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'desire_card' && createdCharacter && !isMasterMode) {
    return (
      <div className={embedded ? 'py-2' : 'min-h-screen bg-[#09090B] dgp-grid-bg flex items-center justify-center p-4'}>
        <DgpCornerFrame className="max-w-2xl mx-auto w-full p-6 sm:p-8 bg-zinc-950/95 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-black border border-[#D4AF37]/40 overflow-hidden shrink-0 flex items-center justify-center">
                <img
                  src={OFFICIAL_DGP_EMBLEM_URL}
                  alt="Desire Grand Prix"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center scale-[1.12]"
                />
              </div>
              <div>
                <div className="text-xs text-[#D4AF37] font-medium">Cartão de Desejo (Desire Card)</div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Registre o Seu Desejo no DGP
                </h2>
              </div>
            </div>
            <Lock className="w-5 h-5 text-[#D4AF37]" aria-hidden="true" />
          </div>

          <div className="p-4 bg-zinc-900/70 border border-[#D4AF37]/30 rounded-xl text-sm text-zinc-300 space-y-2">
            <p>
              Participante <strong className="text-white">{createdCharacter.riderName}</strong>,
              sua ficha foi registrada com sucesso. Agora escreva no Cartão de Desejo o mundo que
              você deseja criar caso vença o Desire Grand Prix.
            </p>
            <p className="text-xs text-[#F5C542]">
              Sigilo absoluto: após enviar, seu Desejo ficará oculto até mesmo para você dentro do
              Spider Phone e só poderá ser consultado pelo Mestre e Administradores.
            </p>
          </div>

          {error && (
            <div className="p-3 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-lg">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmitDesireCard} className="space-y-4">
            <div className="dgp-diagonal-bg p-5 border border-[#D4AF37]/40 rounded-xl space-y-3">
              <label htmlFor="desire-wish-input" className="block text-xs font-semibold text-[#F5C542]">
                Qual é o seu Desejo para o Desire Grand Prix?
              </label>
              <textarea
                id="desire-wish-input"
                rows={4}
                required
                value={wishText}
                onChange={(e) => setWishText(e.target.value)}
                placeholder="Ex: Um mundo onde ninguém precise perder quem ama para os Jyamatos..."
                className="w-full px-4 py-3 text-sm bg-black/80 border border-white/20 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] py-3 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {busy ? 'Selando Cartão de Desejo...' : 'Selar Desejo e Ativar Spider Phone'}
            </button>
          </form>
        </DgpCornerFrame>
      </div>
    );
  }

  const showCategoryCombatNote =
    category === 'jyamato' || category === 'inimigo' || category === 'personalizado';
  const showStaffFields = category === 'supporter' || category === 'admin_dgp' || category === 'personalizado';

  return (
    <div className={embedded ? 'space-y-5' : 'min-h-screen bg-[#09090B] dgp-grid-bg py-8 px-4'}>
      <div className={embedded ? 'space-y-5' : 'max-w-4xl mx-auto space-y-6'}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-[#D4AF37] font-medium flex items-center gap-2">
              <span>
                Etapa {step} de 4 · {isMasterMode ? 'Criador Unificado DGP (Mestre)' : 'Criação Guiada Oficial'}
              </span>
              {isEditingExisting && autoSaveLabel !== 'idle' && (
                <span className="text-zinc-400">
                  ·{' '}
                  {autoSaveLabel === 'saving'
                    ? 'Salvando...'
                    : autoSaveLabel === 'error'
                      ? 'Erro no auto-save'
                      : 'Salvo'}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {isEditingExisting
                ? `Editar Ficha: ${existingCharacter?.riderName || existingCharacter?.civilName}`
                : isMasterMode
                  ? 'Criar Novo Personagem / Entidade DGP'
                  : 'Registro de Participante DGP'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStep(s as 1 | 2 | 3 | 4)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                  step === s
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : typeof step === 'number' && step > s
                      ? 'bg-zinc-900 text-[#F5C542] border-[#D4AF37]/40'
                      : 'bg-zinc-900 text-zinc-500 border-white/10'
                }`}
              >
                0{s}
              </button>
            ))}
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                aria-label="Fechar criador"
                className="min-h-[36px] px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-zinc-300 hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Fechar
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="p-3 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-lg">
            {error}
          </div>
        )}

        <DgpCornerFrame className="p-5 sm:p-7 bg-zinc-950/95">
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-bold text-white">
                01. Categoria, Identidade e História
              </h2>

              {isMasterMode && (
                <div className="space-y-2.5">
                  <div className="text-xs text-zinc-400">Categoria do Personagem</div>
                  {category === 'jogador' && isEditingExisting ? (
                    <div className="p-3 bg-zinc-900 border border-[#D4AF37]/40 rounded-lg text-xs text-[#F5C542]">
                      Categoria vinculada à conta de jogador: <strong>Rider Jogador</strong>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {MASTER_CATEGORIES.map((c) => {
                        const selected = category === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleSelectCategory(c.id)}
                            className={`p-2.5 rounded-lg border text-left transition-colors ${
                              selected
                                ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                                : 'bg-zinc-900/70 border-white/10 text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-xs font-bold">{c.label}</div>
                            <div className="text-[11px] text-zinc-400 line-clamp-2">{c.hint}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {category === 'personalizado' && (
                    <div>
                      <label htmlFor="cc-custom-cat" className="block text-xs text-zinc-400 mb-1">
                        Nome da Categoria Personalizada
                      </label>
                      <input
                        id="cc-custom-cat"
                        type="text"
                        value={customCategoryLabel}
                        onChange={(e) => setCustomCategoryLabel(e.target.value)}
                        placeholder="Ex: Guardião Dimensional, Sponsor VIP"
                        className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                      />
                    </div>
                  )}

                  {category === 'admin_dgp' && (
                    <div className="p-3 bg-amber-950/35 border border-amber-500/40 rounded-lg text-xs text-amber-200 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#F5C542]" aria-hidden="true" />
                      <span>
                        <strong>Aviso de Segurança:</strong> Criar um{' '}
                        <strong>Administrador do DGP</strong> aqui cria apenas uma ficha narrativa /
                        NPC da campanha. Isso <strong>não cria conta de login</strong> e{' '}
                        <strong>não concede permissões administrativas reais</strong> no sistema.
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cc-civil" className="block text-xs text-zinc-400 mb-1">
                    {category === 'jyamato' || category === 'inimigo'
                      ? 'Nome da Entidade / Criatura'
                      : 'Nome Civil Completo'}
                  </label>
                  <input
                    id="cc-civil"
                    type="text"
                    required
                    value={civilName}
                    onChange={(e) => {
                      setCivilName(e.target.value);
                      setName(e.target.value);
                    }}
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label htmlFor="cc-age" className="block text-xs text-zinc-400 mb-1">
                    Idade (ou Ciclo)
                  </label>
                  <input
                    id="cc-age"
                    type="number"
                    min={1}
                    max={999}
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value))}
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
                  />
                </div>
              </div>

              {isMasterMode && showStaffFields && (
                <div className="grid md:grid-cols-2 gap-4 p-4 bg-zinc-900/60 border border-[#D4AF37]/25 rounded-xl">
                  <div>
                    <label htmlFor="cc-dgprole" className="block text-xs text-zinc-400 mb-1">
                      {category === 'admin_dgp'
                        ? 'Cargo / Função no Staff DGP'
                        : 'Papel / Título no DGP'}
                    </label>
                    <input
                      id="cc-dgprole"
                      type="text"
                      value={dgpRoleOrTitle}
                      onChange={(e) => setDgpRoleOrTitle(e.target.value)}
                      placeholder={
                        category === 'admin_dgp'
                          ? 'Ex: Game Master, Produtor, Navegadora'
                          : 'Ex: Patrocinador do Futuro'
                      }
                      className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="cc-visid" className="block text-xs text-zinc-400 mb-1">
                      Identidade Visual / Traje
                    </label>
                    <input
                      id="cc-visid"
                      type="text"
                      value={visualIdentityNotes}
                      onChange={(e) => setVisualIdentityNotes(e.target.value)}
                      placeholder="Ex: Máscara branca, uniforme preto e dourado"
                      className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="cc-spec" className="block text-xs text-zinc-400 mb-1">
                      {category === 'admin_dgp'
                        ? 'Atribuições no DGP'
                        : 'Informações Especiais e Recursos'}
                    </label>
                    <textarea
                      id="cc-spec"
                      rows={2}
                      value={specialInfo}
                      onChange={(e) => setSpecialInfo(e.target.value)}
                      placeholder="Ex: Entrega Drivers, observa combates, envia presentes de apoio..."
                      className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white"
                    />
                  </div>
                  {category === 'supporter' && availableRidersForSupport.length > 0 && (
                    <div className="md:col-span-2 space-y-2">
                      <div className="text-xs text-zinc-400">
                        Riders Apoiados (Relacionamento)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {availableRidersForSupport.map((r) => {
                          const linked = supportedRiderIds.includes(r.id);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() =>
                                setSupportedRiderIds((prev) =>
                                  linked ? prev.filter((id) => id !== r.id) : [...prev, r.id],
                                )
                              }
                              className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                                linked
                                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                                  : 'bg-zinc-950 text-zinc-300 border-white/15 hover:border-white/30'
                              }`}
                            >
                              {r.riderName || r.civilName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cc-pers" className="block text-xs text-zinc-400 mb-1">
                    Personalidade
                  </label>
                  <input
                    id="cc-pers"
                    type="text"
                    value={personality}
                    onChange={(e) => setPersonality(e.target.value)}
                    placeholder="Ex: Analítico, implacável, reservado"
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Imagem / Retrato Principal (URL ou Arquivo)
                  </label>
                  <div className="flex items-center gap-3">
                    <AvatarImage
                      src={civilAvatarUrl}
                      alt="Avatar Principal"
                      fallbackText={civilName || 'DGP'}
                      className="w-11 h-11 rounded-lg"
                    />
                    <input
                      type="url"
                      value={civilAvatarUrl.startsWith('data:') ? '' : civilAvatarUrl}
                      onChange={(e) => setCivilAvatarUrl(e.target.value)}
                      placeholder="https://... ou enviar imagem"
                      className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                    />
                    <label className="cursor-pointer px-3 py-2 text-xs bg-zinc-800 hover:bg-zinc-700 rounded-lg text-white inline-flex items-center gap-1.5 shrink-0">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      Foto
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleUploadImage(e.target.files?.[0], setCivilAvatarUrl)}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="cc-desc" className="block text-xs text-zinc-400 mb-1">
                  Descrição Física e Aparência
                </label>
                <textarea
                  id="cc-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                />
              </div>

              <div>
                <label htmlFor="cc-back" className="block text-xs text-zinc-400 mb-1">
                  História / Origem
                </label>
                <textarea
                  id="cc-back"
                  rows={3}
                  value={backstory}
                  onChange={(e) => setBackstory(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[42px] px-5 py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542]"
                >
                  Próximo: {isRiderCategory(category) ? 'Identidade Rider' : 'Codinome & Visual'}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-bold text-white">
                {isRiderCategory(category)
                  ? '02. Identidade Rider e ID Core'
                  : '02. Codinome em Cena e Visual Tático'}
              </h2>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cc-ridername" className="block text-xs text-zinc-400 mb-1">
                    {isRiderCategory(category)
                      ? 'Nome de Kamen Rider'
                      : 'Nome de Exibição em Cena / Combate'}
                  </label>
                  <input
                    id="cc-ridername"
                    type="text"
                    required
                    value={riderName}
                    onChange={(e) => setRiderName(e.target.value)}
                    placeholder={
                      category === 'jyamato'
                        ? 'Ex: Knight Jyamato'
                        : isRiderCategory(category)
                          ? 'Ex: Kamen Rider Vulpis'
                          : 'Ex: Navegadora DGP'
                    }
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label htmlFor="cc-motif" className="block text-xs text-zinc-400 mb-1">
                    {isRiderCategory(category) ? 'Motif / Animal do ID Core' : 'Arquétipo / Tipo'}
                  </label>
                  <input
                    id="cc-motif"
                    type="text"
                    value={riderMotif}
                    onChange={(e) => setRiderMotif(e.target.value)}
                    placeholder="Ex: Lobo, Raposa, Jyamato, Staff"
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                  />
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="cc-color" className="block text-xs text-zinc-400 mb-1">
                    Cor Temática / ID Core
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      id="cc-color"
                      type="color"
                      value={riderColor}
                      onChange={(e) => setRiderColor(e.target.value)}
                      className="h-10 w-14 bg-zinc-900 border border-white/15 rounded cursor-pointer"
                    />
                    <span className="font-mono text-xs text-zinc-300">{riderColor}</span>
                  </div>
                </div>
                <div>
                  <label htmlFor="cc-symbol" className="block text-xs text-zinc-400 mb-1">
                    Símbolo / Sigla (Spider Phone Visor)
                  </label>
                  <input
                    id="cc-symbol"
                    type="text"
                    value={idCoreSymbol}
                    onChange={(e) => setIdCoreSymbol(e.target.value)}
                    placeholder="Ex: Kitsune, DGP"
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Imagem em Forma Transformada / Combate (URL ou Arquivo)
                </label>
                <div className="flex items-center gap-3">
                  <AvatarImage
                    src={riderAvatarUrl}
                    alt="Forma Transformada"
                    fallbackText={riderName || civilName || 'KR'}
                    accentColor={riderColor}
                    className="w-12 h-12 rounded-lg"
                  />
                  <input
                    type="url"
                    value={riderAvatarUrl.startsWith('data:') ? '' : riderAvatarUrl}
                    onChange={(e) => setRiderAvatarUrl(e.target.value)}
                    placeholder="https://... ou enviar imagem"
                    className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                  />
                  <label className="cursor-pointer px-3 py-2 text-xs bg-zinc-800 hover:bg-zinc-700 rounded-lg text-white inline-flex items-center gap-1.5 shrink-0">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    Foto
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => handleUploadImage(e.target.files?.[0], setRiderAvatarUrl)}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Imagem do ID Core (Opcional — utilizada na Ficha e Overlay OBS)
                </label>
                <div className="flex items-center gap-3">
                  <AvatarImage
                    src={idCoreImageUrl}
                    alt="ID Core"
                    fallbackText={idCoreSymbol || riderMotif || 'ID'}
                    accentColor={riderColor}
                    className="w-12 h-12 rounded-lg"
                  />
                  <input
                    type="url"
                    value={idCoreImageUrl.startsWith('data:') ? '' : idCoreImageUrl}
                    onChange={(e) => setIdCoreImageUrl(e.target.value)}
                    placeholder="https://... ou enviar imagem do ID Core"
                    className="flex-1 px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                  />
                  <label className="cursor-pointer px-3 py-2 text-xs bg-zinc-800 hover:bg-zinc-700 rounded-lg text-white inline-flex items-center gap-1.5 shrink-0">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    ID Core
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => handleUploadImage(e.target.files?.[0], setIdCoreImageUrl)}
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-sm border border-white/15 rounded-lg text-zinc-300 hover:bg-white/5"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="min-h-[42px] px-5 py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542]"
                >
                  Próximo: Atributos e Combate
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    03. Atributos Base (0 a 6) e Recursos
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Regra oficial: role 4x (1d6 - 1) ou ajuste conforme a ficha.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRollInitialAttributes}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-[#D4AF37]/40 text-[#F5C542] text-xs font-semibold rounded-lg transition-colors"
                >
                  <Dices className="w-4 h-4" aria-hidden="true" />
                  Rolar Atributos (4x 1d6-1)
                </button>
              </div>

              {rolledPool && (
                <div className="text-xs text-zinc-300 bg-zinc-900 border border-white/10 p-3 rounded-lg">
                  Resultados sorteados (1d6 - 1):{' '}
                  <span className="font-mono font-bold text-[#F5C542]">
                    {rolledPool.join(' · ')}
                  </span>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                {(
                  [
                    ['mental', 'Mental', 'Inteligência, investigação e tática'],
                    ['fisico', 'Físico', 'Força, impacto e resistência (PV e Defesa)'],
                    ['agilidade', 'Agilidade', 'Velocidade, iniciativa e esquiva'],
                    ['foco', 'Foco', 'Força de vontade e energia (PE)'],
                  ] as const
                ).map(([key, label, hint]) => (
                  <div
                    key={key}
                    className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">{label}</div>
                      <div className="text-xs text-zinc-400">{hint}</div>
                      <div className="text-xs text-[#D4AF37] mt-1">
                        {getAttributeRankLabel(attributes[key])}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Diminuir ${label}`}
                        onClick={() =>
                          setAttributes((prev) => ({
                            ...prev,
                            [key]: clampNaturalAttribute(prev[key] - 1),
                          }))
                        }
                        className="w-8 h-8 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold"
                      >
                        -
                      </button>
                      <span className="w-8 text-center font-mono text-lg font-bold text-white tabular-nums">
                        {attributes[key]}
                      </span>
                      <button
                        type="button"
                        aria-label={`Aumentar ${label}`}
                        onClick={() =>
                          setAttributes((prev) => ({
                            ...prev,
                            [key]: clampNaturalAttribute(prev[key] + 1),
                          }))
                        }
                        className="w-8 h-8 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-4 p-4 bg-zinc-900 border border-[#D4AF37]/30 rounded-xl">
                <div>
                  <div className="text-xs text-zinc-400">PV Máx</div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums">
                    {effectivePvMax}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">PE Máx</div>
                  <div className="font-mono text-2xl font-bold text-[#F5C542] tabular-nums">
                    {effectivePeMax}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-zinc-400">Defesa</div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums">
                    {effectiveDef}
                  </div>
                </div>
              </div>

              {isMasterMode && (
                <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useCustomCombatStats}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setUseCustomCombatStats(checked);
                          if (checked) {
                            setCombatOverrides((prev) => ({
                              ...prev,
                              pvMax: prev.pvMax ?? derived.pvMax,
                              peMax: prev.peMax ?? derived.peMax,
                              defense: prev.defense ?? derived.defense,
                            }));
                          }
                        }}
                      />
                      Personalizar PV / PE / Defesa manualmente (ideal para Chefes, Jyamatos e Inimigos)
                    </label>
                  </div>

                  {useCustomCombatStats && (
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">PV Customizado</label>
                        <input
                          type="number"
                          min={1}
                          value={combatOverrides.pvMax ?? derived.pvMax}
                          onChange={(e) =>
                            setCombatOverrides((p) => ({ ...p, pvMax: Number(e.target.value) }))
                          }
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">PE Customizado</label>
                        <input
                          type="number"
                          min={0}
                          value={combatOverrides.peMax ?? derived.peMax}
                          onChange={(e) =>
                            setCombatOverrides((p) => ({ ...p, peMax: Number(e.target.value) }))
                          }
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Defesa Customizada</label>
                        <input
                          type="number"
                          min={1}
                          value={combatOverrides.defense ?? derived.defense}
                          onChange={(e) =>
                            setCombatOverrides((p) => ({ ...p, defense: Number(e.target.value) }))
                          }
                          className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white font-mono"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Status Inicial</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as 'ativo' | 'inativo' | 'eliminado')}
                        className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white"
                      >
                        <option value="ativo">Ativo</option>
                        <option value="inativo">Inativo / Staff</option>
                        <option value="eliminado">Eliminado (LOSE)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Pontuação DGP</label>
                      <input
                        type="number"
                        value={score}
                        onChange={(e) => setScore(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white font-mono"
                      />
                    </div>
                  </div>

                  {showCategoryCombatNote && (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">
                          Notas de Dano e Padrão Ofensivo
                        </label>
                        <input
                          type="text"
                          value={combatOverrides.damageNote || ''}
                          onChange={(e) =>
                            setCombatOverrides((p) => ({ ...p, damageNote: e.target.value }))
                          }
                          placeholder="Ex: Dano base 4 corpo a corpo, imune a atordoamento"
                          className="w-full px-3 py-2 text-xs bg-zinc-950 border border-white/15 rounded-lg text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">
                          Recompensas ao Derrotar
                        </label>
                        <input
                          type="text"
                          value={combatOverrides.rewards || ''}
                          onChange={(e) =>
                            setCombatOverrides((p) => ({ ...p, rewards: e.target.value }))
                          }
                          placeholder="Ex: +40 pts DGP + Buckle Magnum"
                          className="w-full px-3 py-2 text-xs bg-zinc-950 border border-white/15 rounded-lg text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 text-sm border border-white/15 rounded-lg text-zinc-300 hover:bg-white/5"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="min-h-[42px] px-5 py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542]"
                >
                  Próximo: Driver, Formas & Técnicas
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <h2 className="font-display text-xl font-bold text-white">
                04. {isMasterMode ? 'Driver, Formas, Ataques e Notas' : 'Seleção de Driver e Técnica Obrigatória'}
              </h2>

              <div className="p-3.5 bg-zinc-900 border border-white/10 rounded-lg text-xs text-zinc-300 flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  {userRole === 'jogador' && (
                    <span>
                      Sua categoria é <strong>Jogador</strong>: você pode utilizar exclusivamente o{' '}
                      <strong>Desire Driver</strong> e inicia obrigatoriamente apenas com o{' '}
                      <strong>Rider Kick</strong> na forma base.
                    </span>
                  )}
                  {userRole === 'admin' && (
                    <span>
                      Sua categoria é <strong>Administrador</strong>: você pode escolher apenas{' '}
                      <strong>Vision Driver</strong> ou <strong>Zillion Driver</strong> (Desire
                      Driver não disponível) e inicia com <strong>Rider Kick</strong> na forma base.
                    </span>
                  )}
                  {userRole === 'mestre' && (
                    <span>
                      Modo <strong>Mestre</strong>: acesso total a todos os Drivers (incluindo Sem
                      Driver), Formas (+4 máx.), habilidades personalizadas e notas confidenciais.
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs text-zinc-400 mb-2">Driver</div>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {(isMasterMode
                    ? allowedDrivers
                    : (['Desire Driver', 'Vision Driver', 'Zillion Driver'] as const)
                  ).map((d) => {
                    const permitted = allowedDrivers.includes(d);
                    const selected = driver === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!permitted}
                        onClick={() => setDriver(d)}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          selected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                            : permitted
                              ? 'bg-zinc-900 border-white/15 text-zinc-300 hover:border-white/30'
                              : 'bg-zinc-950 border-white/5 text-zinc-600 cursor-not-allowed opacity-55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-semibold">{d}</span>
                          {!permitted ? (
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : selected ? (
                            <Check className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {!isMasterMode ? (
                <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-3">
                  <div className="text-xs font-semibold text-[#F5C542]">
                    Técnica Inicial Obrigatória: Rider Kick (Forma Base)
                  </div>
                  <div className="grid md:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cc-rk-name" className="block text-xs text-zinc-400 mb-1">
                        Nome da Variação de Rider Kick
                      </label>
                      <input
                        id="cc-rk-name"
                        type="text"
                        value={riderKickName}
                        onChange={(e) => setRiderKickName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white"
                      />
                    </div>
                    <div className="text-xs text-zinc-400 flex items-end pb-2">
                      Ação: Principal · Alcance: Perto · Teste: 1d12 + Físico · Custo: 2 PE · Dano
                      Fixo: 6
                    </div>
                  </div>
                  <div>
                    <label htmlFor="cc-rk-desc" className="block text-xs text-zinc-400 mb-1">
                      Descrição Visual do Golpe
                    </label>
                    <input
                      id="cc-rk-desc"
                      type="text"
                      value={riderKickDesc}
                      onChange={(e) => setRiderKickDesc(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-zinc-950 border border-white/15 rounded-lg text-white"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Formas Rider (Master) */}
                  <div className="p-4 bg-zinc-900/60 border border-white/10 rounded-xl space-y-3">
                    <div className="text-xs font-semibold text-[#F5C542]">
                      Formas / Modos de Transformação (teto +4 por atributo)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {forms.map((f) => (
                        <div
                          key={f.id}
                          className="px-3 py-2 bg-zinc-950 border border-white/15 rounded-lg flex items-center gap-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-white">{f.name}</div>
                            <div className="font-mono text-[11px] text-zinc-400">
                              M+{f.bonuses.mental} F+{f.bonuses.fisico} A+{f.bonuses.agilidade} Fo+{f.bonuses.foco}
                            </div>
                          </div>
                          {forms.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remover forma ${f.name}`}
                              onClick={() => setForms((p) => p.filter((x) => x.id !== f.id))}
                              className="text-zinc-500 hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="grid sm:grid-cols-[1fr_repeat(4,68px)_auto] gap-2 items-end">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Nova Forma</label>
                        <input
                          type="text"
                          value={newFormName}
                          onChange={(e) => setNewFormName(e.target.value)}
                          placeholder="Ex: Magnum Form"
                          className="w-full px-2.5 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                        />
                      </div>
                      {(['mental', 'fisico', 'agilidade', 'foco'] as const).map((k) => (
                        <div key={k}>
                          <label className="block text-[11px] text-zinc-400 capitalize mb-1">
                            {k.slice(0, 3)}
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
                      <button
                        type="button"
                        onClick={handleAddMasterForm}
                        className="px-3 py-1.5 text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-white rounded inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Forma
                      </button>
                    </div>
                  </div>

                  {/* Habilidades & Ataques (Master) */}
                  <div className="p-4 bg-zinc-900/60 border border-white/10 rounded-xl space-y-3">
                    <div className="text-xs font-semibold text-[#F5C542]">
                      Habilidades, Técnicas e Ataques ({abilities.length})
                    </div>
                    {abilities.length > 0 && (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {abilities.map((ab) => (
                          <div
                            key={ab.id}
                            className="p-2.5 bg-zinc-950 border border-white/10 rounded-lg flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {ab.name}{' '}
                                <span className="font-mono text-[#F5C542]">
                                  · {ab.peCost} PE · Dano {ab.damage} · {ab.range}
                                </span>
                              </div>
                              <div className="text-zinc-400 truncate">{ab.description}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAbilities((p) => p.filter((x) => x.id !== ab.id))}
                              className="text-zinc-500 hover:text-red-400 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid sm:grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={newAbName}
                        onChange={(e) => setNewAbName(e.target.value)}
                        placeholder="Nome do ataque/técnica"
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                      />
                      <select
                        value={newAbCat}
                        onChange={(e) => setNewAbCat(e.target.value as AbilityCategory)}
                        className="px-2 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                      >
                        <option value="Técnica de Combate">Técnica de Combate</option>
                        <option value="Habilidade Física">Habilidade Física</option>
                        <option value="Habilidade de Energia">Habilidade de Energia</option>
                        <option value="Habilidade Especial">Habilidade Especial</option>
                      </select>
                      <select
                        value={newAbAction}
                        onChange={(e) => setNewAbAction(e.target.value as ActionType)}
                        className="px-2 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                      >
                        <option value="Principal">Ação Principal</option>
                        <option value="Movimento">Movimento</option>
                        <option value="Rápida">Rápida</option>
                        <option value="Passiva">Passiva</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={newAbPe}
                        onChange={(e) => setNewAbPe(Number(e.target.value))}
                        placeholder="PE"
                        title="Custo em PE"
                        className="px-2.5 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white font-mono"
                      />
                      <input
                        type="number"
                        min={0}
                        value={newAbDamage}
                        onChange={(e) => setNewAbDamage(Number(e.target.value))}
                        placeholder="Dano"
                        title="Dano Fixo"
                        className="px-2.5 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white font-mono"
                      />
                      <input
                        type="text"
                        value={newAbRange}
                        onChange={(e) => setNewAbRange(e.target.value)}
                        placeholder="Alcance (Perto/Longe)"
                        className="px-2.5 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                      />
                      <select
                        value={newAbAttr}
                        onChange={(e) => setNewAbAttr(e.target.value as keyof Attributes | 'none')}
                        className="px-2 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                      >
                        <option value="fisico">Teste: Físico</option>
                        <option value="agilidade">Teste: Agilidade</option>
                        <option value="mental">Teste: Mental</option>
                        <option value="foco">Teste: Foco</option>
                        <option value="none">Sem Teste</option>
                      </select>
                      <input
                        type="text"
                        value={newAbDesc}
                        onChange={(e) => setNewAbDesc(e.target.value)}
                        placeholder="Descrição curta da técnica"
                        className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddMasterAbility}
                        className="px-3 py-1.5 text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-white rounded inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Adicionar
                      </button>
                    </div>
                  </div>

                  {/* Equipamentos & Buckles + Notas */}
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">
                        Equipamentos / Buckles (separados por vírgula)
                      </label>
                      <input
                        type="text"
                        value={equipmentsText}
                        onChange={(e) => setEquipmentsText(e.target.value)}
                        placeholder={
                          availableBuckles.length > 0
                            ? `Ex: ${availableBuckles.slice(0, 2).map((b) => b.name).join(', ')}`
                            : 'Ex: Magnum Shooter, Spider Phone'
                        }
                        className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">
                        Desejo no Cartão (opcional para NPC)
                      </label>
                      <input
                        type="text"
                        value={npcWish}
                        onChange={(e) => setNpcWish(e.target.value)}
                        placeholder="Desejo secreto do personagem"
                        className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">
                        Anotação de Desejo (visível para Admins/Mestre)
                      </label>
                      <input
                        type="text"
                        value={wishAdminNotes}
                        onChange={(e) => setWishAdminNotes(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">
                        Notas Confidenciais do Mestre
                      </label>
                      <input
                        type="text"
                        value={secretMasterNotes}
                        onChange={(e) => setSecretMasterNotes(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-4 py-2 text-sm border border-white/15 rounded-lg text-zinc-300 hover:bg-white/5"
                >
                  Voltar
                </button>
                {isMasterMode ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveMasterCharacter}
                    className="min-h-[44px] px-6 py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] disabled:opacity-50"
                  >
                    {busy
                      ? 'Salvando...'
                      : existingCharacter
                        ? 'Salvar e Concluir Edição'
                        : 'Registrar Ficha na Campanha'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleCreatePlayerCharacter}
                    className="min-h-[44px] px-6 py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] disabled:opacity-50"
                  >
                    {busy ? 'Salvando Ficha...' : 'Concluir Ficha e Abrir Cartão de Desejo'}
                  </button>
                )}
              </div>
            </div>
          )}
        </DgpCornerFrame>
      </div>
    </div>
  );
}
