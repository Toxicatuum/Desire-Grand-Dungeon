import type {
  Ability,
  Attributes,
  BuckleItem,
  CampaignConfig,
  Character,
  CharacterCategory,
  CombatParticipant,
  DriverType,
  Mission,
  RiderForm,
  StreamerOverlaySettings,
  UserRole,
} from './types';

export const MIN_ATTRIBUTE = 0;
export const MAX_NATURAL_ATTRIBUTE = 6;
export const MAX_TRANSFORMATION_BONUS_PER_ATTR = 4;

export const ATTRIBUTE_RANK_LABELS: Record<number, string> = {
  0: 'Inexperiente',
  1: 'Básico',
  2: 'Competente',
  3: 'Experiente',
  4: 'Especialista',
  5: 'Extraordinário',
  6: 'Sobre-Humano',
};

export const CHARACTER_CATEGORY_LABELS: Record<CharacterCategory, string> = {
  jogador: 'Rider Jogador',
  rider_npc: 'Rider NPC',
  supporter: 'Supporter',
  admin_dgp: 'Administrador do DGP',
  npc_comum: 'NPC Comum',
  jyamato: 'Jyamato',
  inimigo: 'Inimigo',
  personalizado: 'Personalizado',
};

export function resolveCharacterCategory(char: Pick<Character, 'category' | 'isNpc' | 'isRiderNpc'>): CharacterCategory {
  if (char.category) return char.category;
  if (!char.isNpc) return 'jogador';
  if (char.isRiderNpc) return 'rider_npc';
  return 'npc_comum';
}

export function getCharacterCategoryLabel(
  category: CharacterCategory | undefined,
  customLabel?: string,
): string {
  if (category === 'personalizado' && customLabel?.trim()) {
    return customLabel.trim();
  }
  return CHARACTER_CATEGORY_LABELS[category || 'jogador'] || 'Participante';
}

export function isRiderCategory(category: CharacterCategory | undefined): boolean {
  return category === 'jogador' || category === 'rider_npc' || !category;
}

export const DIFFICULTY_TABLE = [
  { label: 'Muito Fácil', value: 5 },
  { label: 'Fácil', value: 7 },
  { label: 'Normal', value: 9 },
  { label: 'Difícil', value: 11 },
  { label: 'Muito Difícil', value: 13 },
  { label: 'Extrema', value: 15 },
] as const;

export const DEFAULT_CAMPAIGN_CONFIG: CampaignConfig = {
  campaignName: 'Desire Grand Dungeon',
  seasonTitle: 'Temporada I — Desire Grand Prix',
  critHitBonusDamage: 2,
  critMissMode: 'zero_damage',
  critMissReduction: 0,
  peRecoveryPerTurn: 1,
  allowPlayerAvatarEdit: true,
};

export function clampNaturalAttribute(value: number): number {
  if (!Number.isFinite(value)) return MIN_ATTRIBUTE;
  return Math.max(MIN_ATTRIBUTE, Math.min(MAX_NATURAL_ATTRIBUTE, Math.trunc(value)));
}

export function clampTransformationBonus(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_TRANSFORMATION_BONUS_PER_ATTR, Math.trunc(value)));
}

export function normalizeAttributes(attrs: Attributes): Attributes {
  return {
    mental: clampNaturalAttribute(attrs.mental),
    fisico: clampNaturalAttribute(attrs.fisico),
    agilidade: clampNaturalAttribute(attrs.agilidade),
    foco: clampNaturalAttribute(attrs.foco),
  };
}

export function normalizeFormBonuses(bonuses: Attributes): Attributes {
  return {
    mental: clampTransformationBonus(bonuses.mental),
    fisico: clampTransformationBonus(bonuses.fisico),
    agilidade: clampTransformationBonus(bonuses.agilidade),
    foco: clampTransformationBonus(bonuses.foco),
  };
}

export function getAttributeRankLabel(value: number): string {
  if (value <= 0) return ATTRIBUTE_RANK_LABELS[0];
  if (value >= 6) return ATTRIBUTE_RANK_LABELS[6];
  return ATTRIBUTE_RANK_LABELS[Math.trunc(value)] ?? 'Sobre-Humano';
}

/**
 * Fórmulas oficiais do Livro Básico (Kamen Rider RPG):
 * PV = 10 + (Físico × 2)
 * PE = 5 + (Foco × 2)
 * Defesa = 7 + Físico
 */
export function calculateDerivedStats(attrs: Attributes): {
  pvMax: number;
  peMax: number;
  defense: number;
} {
  const fisico = Math.max(0, Math.trunc(attrs.fisico));
  const foco = Math.max(0, Math.trunc(attrs.foco));
  return {
    pvMax: 10 + fisico * 2,
    peMax: 5 + foco * 2,
    defense: 7 + fisico,
  };
}

export function getEffectiveAttributes(
  civilAttributes: Attributes,
  isTransformed: boolean,
  activeForm?: RiderForm,
): Attributes {
  const base = normalizeAttributes(civilAttributes);
  if (!isTransformed || !activeForm) {
    return base;
  }
  const bonus = normalizeFormBonuses(activeForm.bonuses);
  return {
    mental: base.mental + bonus.mental,
    fisico: base.fisico + bonus.fisico,
    agilidade: base.agilidade + bonus.agilidade,
    foco: base.foco + bonus.foco,
  };
}

export function getCharacterStats(char: Character): {
  effectiveAttributes: Attributes;
  pvMax: number;
  peMax: number;
  defense: number;
} {
  const activeForm = char.forms.find((f) => f.id === char.activeFormId);
  const effectiveAttributes = getEffectiveAttributes(
    char.civilAttributes,
    char.isTransformed,
    activeForm,
  );
  const derived = calculateDerivedStats(effectiveAttributes);
  const ov = char.combatOverrides;
  return {
    effectiveAttributes,
    pvMax:
      ov?.pvMax !== undefined && Number.isFinite(ov.pvMax) && ov.pvMax >= 1
        ? Math.trunc(ov.pvMax)
        : derived.pvMax,
    peMax:
      ov?.peMax !== undefined && Number.isFinite(ov.peMax) && ov.peMax >= 0
        ? Math.trunc(ov.peMax)
        : derived.peMax,
    defense:
      ov?.defense !== undefined && Number.isFinite(ov.defense) && ov.defense >= 1
        ? Math.trunc(ov.defense)
        : derived.defense,
  };
}

export function getAllowedDriversForRole(role: UserRole): Array<DriverType | 'Sem Driver'> {
  if (role === 'jogador') {
    return ['Desire Driver'];
  }
  if (role === 'admin') {
    return ['Vision Driver', 'Zillion Driver'];
  }
  return [
    'Desire Driver',
    'Vision Driver',
    'Zillion Driver',
    'Laser Raise Riser',
    'Laser Raise Driver',
    'Custom Driver',
    'Sem Driver',
  ];
}

export function validateDriverForRole(
  role: UserRole,
  driver: DriverType | 'Sem Driver',
): { valid: boolean; reason?: string } {
  const allowed = getAllowedDriversForRole(role);
  if (allowed.includes(driver)) {
    return { valid: true };
  }
  if (role === 'jogador') {
    return {
      valid: false,
      reason: 'Jogadores comuns só podem utilizar o Desire Driver na criação de personagem.',
    };
  }
  if (role === 'admin') {
    return {
      valid: false,
      reason: 'Administradores só podem escolher Vision Driver ou Zillion Driver.',
    };
  }
  return { valid: false, reason: 'Driver não permitido.' };
}

export function validateCreationAbilities(
  role: UserRole,
  abilities: Ability[],
): { valid: boolean; reason?: string } {
  if (role === 'mestre') return { valid: true };
  if (abilities.length !== 1 || !abilities[0].isRiderKick) {
    return {
      valid: false,
      reason: 'Na criação inicial, Riders jogadores começam obrigatoriamente apenas com o Rider Kick na forma base.',
    };
  }
  return { valid: true };
}

/**
 * Rolagem inicial de atributos do Livro Básico: 1d6 - 1 (gera 0..5).
 */
export function convertD6ToInitialAttribute(d6Value: number): number {
  const clamped = Math.max(1, Math.min(6, Math.trunc(d6Value)));
  return clamped - 1;
}

export function resolveD12Test(
  rollD12: number,
  attributeValue: number,
  targetDifficultyOrDef: number,
): {
  rollD12: number;
  total: number;
  success: boolean;
  isCriticalHit: boolean;
  isCriticalMiss: boolean;
} {
  const total = rollD12 + attributeValue;
  const isCriticalHit = rollD12 === 12;
  const isCriticalMiss = rollD12 === 1;
  // Acerto crítico garante sucesso quando iguala ou supera, ou conforme regra do mestre;
  // regra base do livro: total >= dificuldade.
  const success = isCriticalMiss ? false : isCriticalHit ? true : total >= targetDifficultyOrDef;
  return {
    rollD12,
    total,
    success,
    isCriticalHit,
    isCriticalMiss,
  };
}

export function calculateAttackDamage(
  fixedDamage: number,
  outcome: 'normal' | 'critical_hit' | 'critical_miss',
  config: CampaignConfig,
): number {
  const base = Math.max(0, Math.trunc(fixedDamage));
  if (outcome === 'normal') return base;
  if (outcome === 'critical_hit') {
    return base + Math.max(0, Math.trunc(config.critHitBonusDamage));
  }
  if (config.critMissMode === 'zero_damage') return 0;
  if (config.critMissMode === 'half_damage') return Math.floor(base / 2);
  return Math.max(0, base - Math.max(0, Math.trunc(config.critMissReduction)));
}

/**
 * Regra oficial de Iniciativa / Ordem de Turnos:
 * Maior Agilidade age primeiro; empate desempatado por Mental.
 */
export function sortCombatParticipants<T extends Pick<CombatParticipant, 'name' | 'attributes'>>(
  list: T[],
): T[] {
  return [...list].sort((a, b) => {
    if (b.attributes.agilidade !== a.attributes.agilidade) {
      return b.attributes.agilidade - a.attributes.agilidade;
    }
    if (b.attributes.mental !== a.attributes.mental) {
      return b.attributes.mental - a.attributes.mental;
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

export function applyTurnPeRecovery(
  participant: CombatParticipant,
  recoveryAmount: number = 1,
): CombatParticipant {
  if (participant.isEliminated || participant.pvCurrent <= 0) {
    return participant;
  }
  return {
    ...participant,
    peCurrent: Math.min(participant.peMax, participant.peCurrent + Math.max(0, recoveryAmount)),
  };
}

export function canViewerReadWish(role: UserRole): boolean {
  return role === 'mestre' || role === 'admin';
}

export function sanitizeCharacterForViewer(
  character: Character,
  viewerRole: UserRole,
): Character {
  const copy: Character = { ...character };
  if (!canViewerReadWish(viewerRole)) {
    delete copy.wish;
    delete copy.wishAdminNotes;
    delete copy.secretMasterNotes;
  } else if (viewerRole !== 'mestre') {
    delete copy.secretMasterNotes;
  }
  return copy;
}

export function sanitizeCharacterForObs(character: Character): Omit<
  Character,
  'wish' | 'wishAdminNotes' | 'secretMasterNotes' | 'history'
> {
  const {
    wish: _wish,
    wishAdminNotes: _notes,
    secretMasterNotes: _secret,
    history: _history,
    ...publicPart
  } = character;
  return publicPart;
}

export function sanitizeMissionForObs(mission: Mission): Mission | null {
  if (!mission.revealedToPlayers || mission.status === 'oculta') {
    return null;
  }
  return mission;
}

export type NormalizedStreamerSettings = Required<StreamerOverlaySettings>;

export const DEFAULT_STREAMER_SETTINGS: NormalizedStreamerSettings = {
  scene: 'Cena de Jogo',
  showMainHud: true,
  showPlayersHud: true,
  showPvOverlay: true,
  showEquipmentOverlay: true,
  showCombat: true,
  showTurnOrder: true,
  showDice: true,
  showScoreboard: true,
  showAnnouncements: true,
  showMissionInfo: true,
  autoShowDiceOnRoll: true,
  featuredCharacterId: null,
  selectedCharacterIds: [],
  pvBarOrientation: 'horizontal',
  overlayScale: 'normal',
  overlayPosition: 'top-left',
  overlayLayout: 'row',
  activeEvent: null,
};

export function normalizeStreamerSettings(
  raw?: Partial<StreamerOverlaySettings> | null,
): NormalizedStreamerSettings {
  const r = raw ?? {};
  const pvBarOrientation =
    r.pvBarOrientation === 'vertical' || r.pvBarOrientation === 'numeric'
      ? r.pvBarOrientation
      : 'horizontal';
  const overlayScale =
    r.overlayScale === 'compact' || r.overlayScale === 'large' ? r.overlayScale : 'normal';
  const overlayPosition =
    r.overlayPosition === 'top-right' ||
    r.overlayPosition === 'bottom-left' ||
    r.overlayPosition === 'bottom-right' ||
    r.overlayPosition === 'center'
      ? r.overlayPosition
      : 'top-left';
  const overlayLayout =
    r.overlayLayout === 'column' || r.overlayLayout === 'grid' ? r.overlayLayout : 'row';

  return {
    scene: r.scene || DEFAULT_STREAMER_SETTINGS.scene,
    showMainHud: r.showMainHud ?? true,
    showPlayersHud: r.showPlayersHud ?? true,
    showPvOverlay: r.showPvOverlay ?? true,
    showEquipmentOverlay: r.showEquipmentOverlay ?? true,
    showCombat: r.showCombat ?? true,
    showTurnOrder: r.showTurnOrder ?? true,
    showDice: r.showDice ?? true,
    showScoreboard: r.showScoreboard ?? true,
    showAnnouncements: r.showAnnouncements ?? true,
    showMissionInfo: r.showMissionInfo ?? true,
    autoShowDiceOnRoll: r.autoShowDiceOnRoll ?? true,
    featuredCharacterId: r.featuredCharacterId ?? null,
    selectedCharacterIds: Array.isArray(r.selectedCharacterIds)
      ? r.selectedCharacterIds.map(String).filter(Boolean)
      : [],
    pvBarOrientation,
    overlayScale,
    overlayPosition,
    overlayLayout,
    activeEvent: r.activeEvent ?? null,
  };
}

/**
 * Returns ONLY the Buckles currently equipped on the character's active form.
 * Never returns unequipped inventory items.
 */
export function resolveCharacterEquippedBuckles(
  char: Pick<Character, 'activeFormId' | 'forms'>,
  bucklesCatalog: BuckleItem[],
): BuckleItem[] {
  const activeForm = char.forms.find((f) => f.id === char.activeFormId) || char.forms[0];
  if (!activeForm || !Array.isArray(activeForm.equippedBuckleIds)) {
    return [];
  }
  const byId = new Map(bucklesCatalog.map((b) => [b.id, b]));
  const result: BuckleItem[] = [];
  for (const id of activeForm.equippedBuckleIds) {
    const found = byId.get(id);
    if (found) {
      result.push(found);
    }
  }
  return result;
}

export function filterCharactersForObsOverlay<T extends Pick<Character, 'id' | 'archived'>>(
  characters: T[],
  selectedCharacterIds?: string[],
): T[] {
  const nonArchived = characters.filter((c) => !c.archived);
  if (!selectedCharacterIds || selectedCharacterIds.length === 0) {
    return nonArchived;
  }
  const allowed = new Set(selectedCharacterIds);
  const filtered = nonArchived.filter((c) => allowed.has(c.id));
  return filtered.length > 0 ? filtered : nonArchived;
}
