export type UserRole = 'mestre' | 'admin' | 'jogador';

export type ConnectionStatus = 'online' | 'ausente' | 'em_missao' | 'offline';

export type DriverType =
  | 'Desire Driver'
  | 'Vision Driver'
  | 'Zillion Driver'
  | 'Laser Raise Riser'
  | 'Laser Raise Driver'
  | 'Custom Driver';

export type AbilityCategory =
  | 'Habilidade Física'
  | 'Técnica de Combate'
  | 'Habilidade de Energia'
  | 'Habilidade Especial';

export type ActionType = 'Principal' | 'Movimento' | 'Rápida' | 'Passiva';

export interface Attributes {
  mental: number;
  fisico: number;
  agilidade: number;
  foco: number;
}

export interface RiderForm {
  id: string;
  name: string;
  bonuses: Attributes; // cada atributo limitado a +4 na transformação
  equippedBuckleIds: string[];
  notes?: string;
}

export interface Ability {
  id: string;
  name: string;
  category: AbilityCategory;
  actionType: ActionType;
  peCost: number;
  damage: number;
  range: string;
  testAttribute: keyof Attributes | 'none';
  description: string;
  isRiderKick?: boolean;
}

export type CharacterCategory =
  | 'jogador'
  | 'rider_npc'
  | 'supporter'
  | 'admin_dgp'
  | 'npc_comum'
  | 'jyamato'
  | 'inimigo'
  | 'personalizado';

export interface CharacterCombatOverrides {
  pvMax?: number;
  peMax?: number;
  defense?: number;
  damageNote?: string;
  rewards?: string;
}

export interface SpecialInviteState {
  version: number;
  title: string;
  subtitle: string;
  message: string;
  updatedAt: string;
}

export interface Character {
  id: string;
  ownerUserId: string | null;
  isNpc: boolean;
  isRiderNpc: boolean;
  category?: CharacterCategory;
  customCategoryLabel?: string;
  archived?: boolean;
  name: string;
  civilName: string;
  age: number;
  description: string;
  personality: string;
  backstory: string;
  civilAvatarUrl: string;
  riderName: string;
  riderMotif: string;
  riderColor: string;
  riderAvatarUrl: string;
  idCoreSymbol: string;
  idCoreImageUrl?: string;
  driver: DriverType | 'Sem Driver';
  driverImageUrl?: string;
  status: 'ativo' | 'eliminado' | 'inativo';
  score: number;
  isTransformed: boolean;
  activeFormId: string;
  civilAttributes: Attributes;
  forms: RiderForm[];
  pvCurrent: number;
  peCurrent: number;
  abilities: Ability[];
  equipments: string[];
  dgpRoleOrTitle?: string;
  visualIdentityNotes?: string;
  specialInfo?: string;
  supportedRiderIds?: string[];
  combatOverrides?: CharacterCombatOverrides;
  wish?: string; // Omitido para 'jogador' e OBS
  wishSubmitted: boolean;
  wishAdminNotes?: string;
  secretMasterNotes?: string;
  history: Array<{ id: string; timestamp: string; summary: string; actor: string }>;
  updatedAt: string;
}

export type BuckleCategory = 'Large Buckle' | 'Small Buckle' | 'Especial' | 'Personalizado';

export interface BuckleItem {
  id: string;
  name: string;
  category: BuckleCategory;
  imageUrl: string;
  description: string;
  effects: string;
  attributeBonuses: Attributes;
  unlockedAbilities: Ability[];
  peCost: number;
  restrictions: string;
  compatibleDrivers: DriverType[];
  createdBy: string;
}

export type InventoryCategory =
  | 'Raise Buckles'
  | 'Buckles'
  | 'Armas'
  | 'Equipamentos'
  | 'Itens Especiais'
  | 'Consumíveis'
  | 'Outros';

export interface InventoryEntry {
  id: string;
  characterId: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  imageUrl: string;
  description: string;
  effect: string;
  buckleId?: string;
}

export type MissionStatus = 'disponivel' | 'em_andamento' | 'concluida' | 'falha' | 'oculta';

export interface Mission {
  id: string;
  title: string;
  type: string;
  description: string;
  objectives: string[];
  deadline: string;
  rewards: string;
  scoreReward: number;
  status: MissionStatus;
  assignedCharacterIds: string[];
  acceptedByCharacterIds: string[];
  revealedToPlayers: boolean;
  createdAt: string;
}

export interface EnemyTemplate {
  id: string;
  name: string;
  category: 'Jyamato' | 'Chefe Jyamato' | 'GM Rider' | 'Personalizado';
  pvMax: number;
  peMax: number;
  defense: number;
  attributes: Attributes;
  abilities: Ability[];
  notes: string;
  imageUrl: string;
}

export interface CombatParticipant {
  id: string;
  sourceType: 'character' | 'enemy' | 'npc';
  sourceId: string;
  name: string;
  riderName: string;
  color: string;
  avatarUrl: string;
  attributes: Attributes;
  pvCurrent: number;
  pvMax: number;
  peCurrent: number;
  peMax: number;
  defense: number;
  tempEffects: string[];
  isEliminated: boolean;
}

export interface CombatLogEntry {
  id: string;
  timestamp: string;
  round: number;
  actorName: string;
  message: string;
  kind: 'turn' | 'damage' | 'heal' | 'roll' | 'effect' | 'system';
}

export interface CombatSession {
  id: string;
  title: string;
  isActive: boolean;
  round: number;
  currentTurnIndex: number;
  participants: CombatParticipant[];
  logs: CombatLogEntry[];
  startedAt: string;
}

export interface CampaignConfig {
  campaignName: string;
  seasonTitle: string;
  critHitBonusDamage: number;
  critMissMode: 'zero_damage' | 'half_damage' | 'master_choice';
  critMissReduction: number;
  peRecoveryPerTurn: number;
  allowPlayerAvatarEdit: boolean;
}

export interface DgpRuleChapter {
  id: string;
  orderIndex: number;
  title: string;
  summary: string;
  content: string;
  updatedAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  category: 'Oficial DGP' | 'Missão' | 'Regra' | 'Evento' | 'Eliminação';
  content: string;
  isPinned: boolean;
  authorName: string;
  createdAt: string;
}

export interface ChatChannel {
  id: string;
  name: string;
  type: 'group' | 'private';
  participantUserIds: string[];
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  senderUserId: string;
  senderName: string;
  senderCharacterName: string;
  senderAvatarUrl: string;
  content: string;
  imageUrl?: string;
  diceRoll?: DiceRollRecord;
  createdAt: string;
}

export interface DiceRollRecord {
  id: string;
  userId: string;
  rollerName: string;
  dieType: number; // 4, 6, 8, 10, 12, 20, 100
  count: number;
  modifier: number;
  results: number[];
  total: number;
  label: string;
  attributeUsed?: string;
  isCriticalHit?: boolean;
  isCriticalMiss?: boolean;
  approvedForObs: boolean;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  eventType: 'Sessão' | 'Prazo de Missão' | 'Evento Especial';
  dateIso: string;
  description: string;
  rsvps: Record<string, 'confirmado' | 'talvez' | 'ausente'>;
}

export interface NotificationItem {
  id: string;
  userId: string | null; // null = global
  category: 'mensagem' | 'missao' | 'inventario' | 'aviso' | 'sessao' | 'combate' | 'sistema';
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export type StreamerScene =
  | 'Início da Live'
  | 'Espera / Pré-sessão'
  | 'Pausa'
  | 'Cena de Jogo'
  | 'Combate'
  | 'Encerramento'
  | 'Resultado da Missão'
  | 'Classificação DGP';

export type PvBarOrientation = 'horizontal' | 'vertical' | 'numeric';
export type OverlayScale = 'compact' | 'normal' | 'large';
export type OverlayPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
export type OverlayLayout = 'row' | 'column' | 'grid';

export interface StreamerOverlaySettings {
  scene: StreamerScene;
  showMainHud: boolean;
  showPlayersHud: boolean;
  showPvOverlay?: boolean;
  showEquipmentOverlay?: boolean;
  showCombat: boolean;
  showTurnOrder: boolean;
  showDice: boolean;
  showScoreboard: boolean;
  showAnnouncements: boolean;
  showMissionInfo: boolean;
  autoShowDiceOnRoll: boolean;
  featuredCharacterId: string | null;
  selectedCharacterIds?: string[];
  pvBarOrientation?: PvBarOrientation;
  overlayScale?: OverlayScale;
  overlayPosition?: OverlayPosition;
  overlayLayout?: OverlayLayout;
  activeEvent: {
    id: string;
    type:
      | 'henshin'
      | 'new_participant'
      | 'mission_start'
      | 'dgp_announcement'
      | 'jyamato_appears'
      | 'combat_start'
      | 'rider_eliminated'
      | 'ranking_change'
      | 'mission_victory'
      | 'info_reveal';
    title: string;
    subtitle: string;
    accentColor: string;
    triggeredAt: string;
  } | null;
}
