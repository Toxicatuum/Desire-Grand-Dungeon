import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTurnPeRecovery,
  calculateAttackDamage,
  calculateDerivedStats,
  clampNaturalAttribute,
  clampTransformationBonus,
  convertD6ToInitialAttribute,
  DEFAULT_CAMPAIGN_CONFIG,
  getCharacterCategoryLabel,
  getCharacterStats,
  getEffectiveAttributes,
  isRiderCategory,
  resolveD12Test,
  sanitizeCharacterForObs,
  sanitizeCharacterForViewer,
  sanitizeMissionForObs,
  sortCombatParticipants,
  validateCreationAbilities,
  validateDriverForRole,
} from './rules';
import type { Character, CombatParticipant, Mission } from './types';

test('Resource formulas match Kamen Rider RPG base book', () => {
  const stats = calculateDerivedStats({ mental: 2, fisico: 3, agilidade: 4, foco: 2 });
  assert.equal(stats.pvMax, 16); // 10 + 3*2
  assert.equal(stats.peMax, 9); // 5 + 2*2
  assert.equal(stats.defense, 10); // 7 + 3
});

test('Natural attributes clamp 0..6 and transformation bonus caps at +4 per attribute', () => {
  assert.equal(clampNaturalAttribute(-2), 0);
  assert.equal(clampNaturalAttribute(9), 6);
  assert.equal(clampTransformationBonus(6), 4);
  assert.equal(clampTransformationBonus(-1), 0);

  const eff = getEffectiveAttributes(
    { mental: 2, fisico: 3, agilidade: 4, foco: 1 },
    true,
    {
      id: 'f1',
      name: 'Boost Magnum',
      bonuses: { mental: 1, fisico: 5, agilidade: 4, foco: 0 },
      equippedBuckleIds: [],
    },
  );
  assert.deepEqual(eff, {
    mental: 3,
    fisico: 7, // 3 + capped 4
    agilidade: 8, // 4 + 4
    foco: 1,
  });

  const civil = getEffectiveAttributes(
    { mental: 2, fisico: 3, agilidade: 4, foco: 1 },
    false,
    {
      id: 'f1',
      name: 'Boost Magnum',
      bonuses: { mental: 1, fisico: 4, agilidade: 4, foco: 0 },
      equippedBuckleIds: [],
    },
  );
  assert.deepEqual(civil, { mental: 2, fisico: 3, agilidade: 4, foco: 1 });
});

test('Role Driver restrictions strictly enforce Jogador vs Administrador vs Mestre including Sem Driver', () => {
  assert.equal(validateDriverForRole('jogador', 'Desire Driver').valid, true);
  assert.equal(validateDriverForRole('jogador', 'Vision Driver').valid, false);
  assert.equal(validateDriverForRole('jogador', 'Zillion Driver').valid, false);
  assert.equal(validateDriverForRole('jogador', 'Sem Driver').valid, false);

  assert.equal(validateDriverForRole('admin', 'Vision Driver').valid, true);
  assert.equal(validateDriverForRole('admin', 'Zillion Driver').valid, true);
  assert.equal(validateDriverForRole('admin', 'Desire Driver').valid, false);
  assert.equal(validateDriverForRole('admin', 'Sem Driver').valid, false);

  assert.equal(validateDriverForRole('mestre', 'Laser Raise Riser').valid, true);
  assert.equal(validateDriverForRole('mestre', 'Desire Driver').valid, true);
  assert.equal(validateDriverForRole('mestre', 'Sem Driver').valid, true);
});

test('Initial player creation allows only Rider Kick', () => {
  const valid = validateCreationAbilities('jogador', [
    {
      id: 'rk',
      name: 'Rider Kick',
      category: 'Técnica de Combate',
      actionType: 'Principal',
      peCost: 2,
      damage: 6,
      range: 'Perto',
      testAttribute: 'fisico',
      description: 'Golpe finalizador.',
      isRiderKick: true,
    },
  ]);
  assert.equal(valid.valid, true);

  const invalid = validateCreationAbilities('jogador', [
    {
      id: 'ab1',
      name: 'Golpe Extra',
      category: 'Habilidade Física',
      actionType: 'Principal',
      peCost: 1,
      damage: 4,
      range: 'Perto',
      testAttribute: 'fisico',
      description: 'Extra.',
    },
  ]);
  assert.equal(invalid.valid, false);
});

test('Initial 1d6-1 conversion yields 0..5', () => {
  assert.equal(convertD6ToInitialAttribute(1), 0);
  assert.equal(convertD6ToInitialAttribute(6), 5);
});

test('D12 test resolution and configurable crit damage work accurately', () => {
  const hit = resolveD12Test(8, 3, 11);
  assert.equal(hit.total, 11);
  assert.equal(hit.success, true);

  const critHit = resolveD12Test(12, 0, 15);
  assert.equal(critHit.isCriticalHit, true);
  assert.equal(critHit.success, true);

  const critMiss = resolveD12Test(1, 6, 5);
  assert.equal(critMiss.isCriticalMiss, true);
  assert.equal(critMiss.success, false);

  assert.equal(calculateAttackDamage(6, 'normal', DEFAULT_CAMPAIGN_CONFIG), 6);
  assert.equal(calculateAttackDamage(6, 'critical_hit', DEFAULT_CAMPAIGN_CONFIG), 8);
  assert.equal(calculateAttackDamage(6, 'critical_miss', DEFAULT_CAMPAIGN_CONFIG), 0);
});

test('Combat turn order sorts by Agilidade desc then Mental desc and recovers +1 PE', () => {
  const p1: CombatParticipant = {
    id: '1',
    sourceType: 'character',
    sourceId: 'c1',
    name: 'Ace',
    riderName: 'Geats',
    color: '#fff',
    avatarUrl: '',
    attributes: { mental: 4, fisico: 3, agilidade: 4, foco: 2 },
    pvCurrent: 16,
    pvMax: 16,
    peCurrent: 4,
    peMax: 9,
    defense: 10,
    tempEffects: [],
    isEliminated: false,
  };
  const p2: CombatParticipant = {
    ...p1,
    id: '2',
    name: 'Keiwa',
    riderName: 'Tycoon',
    attributes: { mental: 2, fisico: 2, agilidade: 4, foco: 3 },
  };
  const p3: CombatParticipant = {
    ...p1,
    id: '3',
    name: 'Neon',
    riderName: 'Na-Go',
    attributes: { mental: 3, fisico: 1, agilidade: 5, foco: 2 },
  };

  const ordered = sortCombatParticipants([p2, p1, p3]);
  assert.deepEqual(
    ordered.map((p) => p.name),
    ['Neon', 'Ace', 'Keiwa'],
  );

  const recovered = applyTurnPeRecovery(p1, 1);
  assert.equal(recovered.peCurrent, 5);
});

test('getCharacterStats respects combatOverrides for custom Jyamato/Enemy bosses and category helpers work', () => {
  const boss: Character = {
    id: 'npc-boss',
    ownerUserId: null,
    isNpc: true,
    isRiderNpc: false,
    category: 'jyamato',
    name: 'Knight Jyamato',
    civilName: 'Knight Jyamato',
    age: 1,
    description: '',
    personality: '',
    backstory: '',
    civilAvatarUrl: '',
    riderName: 'Knight Jyamato',
    riderMotif: 'Jyamato',
    riderColor: '#DC2626',
    riderAvatarUrl: '',
    idCoreSymbol: 'Jyamato',
    driver: 'Sem Driver',
    status: 'ativo',
    score: 0,
    isTransformed: false,
    activeFormId: 'base',
    civilAttributes: { mental: 2, fisico: 4, agilidade: 3, foco: 2 },
    forms: [],
    pvCurrent: 45,
    peCurrent: 14,
    abilities: [],
    equipments: [],
    combatOverrides: { pvMax: 45, peMax: 14, defense: 13 },
    wishSubmitted: false,
    history: [],
    updatedAt: '',
  };

  const stats = getCharacterStats(boss);
  assert.equal(stats.pvMax, 45);
  assert.equal(stats.peMax, 14);
  assert.equal(stats.defense, 13);
  assert.equal(getCharacterCategoryLabel('jyamato'), 'Jyamato');
  assert.equal(getCharacterCategoryLabel('personalizado', 'Guardião DGP'), 'Guardião DGP');
  assert.equal(isRiderCategory('jogador'), true);
  assert.equal(isRiderCategory('rider_npc'), true);
  assert.equal(isRiderCategory('admin_dgp'), false);
  assert.equal(isRiderCategory('supporter'), false);
});

test('Wish privacy sanitizer strips Wish for Jogador and OBS overlays, allows Admin and Mestre', () => {
  const char: Character = {
    id: 'c1',
    ownerUserId: 'u1',
    isNpc: false,
    isRiderNpc: false,
    name: 'Ace Ukiyo',
    civilName: 'Ace Ukiyo',
    age: 21,
    description: 'Misterioso.',
    personality: 'Confiante',
    backstory: 'Participante veterano',
    civilAvatarUrl: '',
    riderName: 'Kamen Rider Geats',
    riderMotif: 'Raposa',
    riderColor: '#DC2626',
    riderAvatarUrl: '',
    idCoreSymbol: 'Kitsune',
    driver: 'Desire Driver',
    status: 'ativo',
    score: 100,
    isTransformed: false,
    activeFormId: 'base',
    civilAttributes: { mental: 3, fisico: 3, agilidade: 4, foco: 2 },
    forms: [],
    pvCurrent: 16,
    peCurrent: 9,
    abilities: [],
    equipments: [],
    wish: 'Um mundo onde eu seja parte da família DGP.',
    wishSubmitted: true,
    wishAdminNotes: 'Nota confidencial do Mestre',
    secretMasterNotes: 'Segredo absoluto',
    history: [],
    updatedAt: '',
  };

  const forPlayer = sanitizeCharacterForViewer(char, 'jogador');
  assert.equal(forPlayer.wish, undefined);
  assert.equal(forPlayer.wishAdminNotes, undefined);
  assert.equal(forPlayer.secretMasterNotes, undefined);
  assert.equal(forPlayer.wishSubmitted, true);

  const forAdmin = sanitizeCharacterForViewer(char, 'admin');
  assert.equal(forAdmin.wish, char.wish);
  assert.equal(forAdmin.wishAdminNotes, char.wishAdminNotes);
  assert.equal(forAdmin.secretMasterNotes, undefined);

  const forMestre = sanitizeCharacterForViewer(char, 'mestre');
  assert.equal(forMestre.wish, char.wish);
  assert.equal(forMestre.secretMasterNotes, char.secretMasterNotes);

  const forObs = sanitizeCharacterForObs(char);
  assert.equal('wish' in forObs, false);
  assert.equal('wishAdminNotes' in forObs, false);
  assert.equal('secretMasterNotes' in forObs, false);

  const hiddenMission: Mission = {
    id: 'm1',
    title: 'Secreta',
    type: 'Investigação',
    description: 'Oculta',
    objectives: [],
    deadline: '',
    rewards: '',
    scoreReward: 50,
    status: 'oculta',
    assignedCharacterIds: [],
    acceptedByCharacterIds: [],
    revealedToPlayers: false,
    createdAt: '',
  };
  assert.equal(sanitizeMissionForObs(hiddenMission), null);
});

import {
  filterCharactersForObsOverlay,
  normalizeStreamerSettings,
  resolveCharacterEquippedBuckles,
} from './rules';
import { getDriverVisualInfo, OFFICIAL_DGP_EMBLEM_URL } from './driverAssets';
import type { BuckleItem } from './types';

test('normalizeStreamerSettings fills safe defaults for PV & Equipment OBS overlay controls', () => {
  const norm = normalizeStreamerSettings({
    pvBarOrientation: 'vertical',
    overlayScale: 'large',
    overlayPosition: 'bottom-right',
    overlayLayout: 'grid',
    selectedCharacterIds: ['c1', 'c2'],
  });
  assert.equal(norm.showPvOverlay, true);
  assert.equal(norm.showEquipmentOverlay, true);
  assert.equal(norm.pvBarOrientation, 'vertical');
  assert.equal(norm.overlayScale, 'large');
  assert.equal(norm.overlayPosition, 'bottom-right');
  assert.equal(norm.overlayLayout, 'grid');
  assert.deepEqual(norm.selectedCharacterIds, ['c1', 'c2']);

  const invalidFallback = normalizeStreamerSettings({
    pvBarOrientation: 'invalid' as unknown as 'horizontal',
    overlayScale: 'huge' as unknown as 'normal',
  });
  assert.equal(invalidFallback.pvBarOrientation, 'horizontal');
  assert.equal(invalidFallback.overlayScale, 'normal');
});

test('resolveCharacterEquippedBuckles strictly returns ONLY currently equipped Buckles in active form', () => {
  const catalog: BuckleItem[] = [
    {
      id: 'b-magnum',
      name: 'Magnum Raise Buckle',
      category: 'Large Buckle',
      imageUrl: '/uploads/magnum.png',
      description: '',
      effects: '',
      attributeBonuses: { mental: 0, fisico: 1, agilidade: 1, foco: 0 },
      unlockedAbilities: [],
      peCost: 1,
      restrictions: '',
      compatibleDrivers: ['Desire Driver'],
      createdBy: 'mestre',
    },
    {
      id: 'b-boost',
      name: 'Boost Raise Buckle',
      category: 'Large Buckle',
      imageUrl: '/uploads/boost.png',
      description: '',
      effects: '',
      attributeBonuses: { mental: 0, fisico: 2, agilidade: 2, foco: 0 },
      unlockedAbilities: [],
      peCost: 2,
      restrictions: '',
      compatibleDrivers: ['Desire Driver'],
      createdBy: 'mestre',
    },
    {
      id: 'b-zombie',
      name: 'Zombie Raise Buckle',
      category: 'Large Buckle',
      imageUrl: '/uploads/zombie.png',
      description: '',
      effects: '',
      attributeBonuses: { mental: 0, fisico: 2, agilidade: 0, foco: 0 },
      unlockedAbilities: [],
      peCost: 1,
      restrictions: '',
      compatibleDrivers: ['Desire Driver'],
      createdBy: 'mestre',
    },
  ];

  const char = {
    activeFormId: 'form-2',
    forms: [
      {
        id: 'form-1',
        name: 'Entry',
        bonuses: { mental: 0, fisico: 0, agilidade: 0, foco: 0 },
        equippedBuckleIds: ['b-zombie'],
      },
      {
        id: 'form-2',
        name: 'MagnumBoost',
        bonuses: { mental: 0, fisico: 2, agilidade: 2, foco: 0 },
        equippedBuckleIds: ['b-magnum', 'b-boost'],
      },
    ],
  };

  const equipped = resolveCharacterEquippedBuckles(char, catalog);
  assert.deepEqual(
    equipped.map((b) => b.id),
    ['b-magnum', 'b-boost'],
  );
  // Zombie is in another inactive form / inventory, NOT active form
  assert.equal(equipped.some((b) => b.id === 'b-zombie'), false);
});

test('filterCharactersForObsOverlay excludes archived characters and respects selectedCharacterIds', () => {
  const chars = [
    { id: 'c1', archived: false },
    { id: 'c2', archived: true },
    { id: 'c3', archived: false },
  ];
  assert.deepEqual(
    filterCharactersForObsOverlay(chars, []).map((c) => c.id),
    ['c1', 'c3'],
  );
  assert.deepEqual(
    filterCharactersForObsOverlay(chars, ['c3']).map((c) => c.id),
    ['c3'],
  );
});

test('getDriverVisualInfo maps official Driver artwork by transformed state and custom override', () => {
  assert.equal(OFFICIAL_DGP_EMBLEM_URL, '/assets/aistudio/image_057add12.png');
  assert.equal(getDriverVisualInfo('Desire Driver', false).badge, 'BASE');
  assert.equal(getDriverVisualInfo('Desire Driver', true).badge, 'ATIVO');
  assert.equal(getDriverVisualInfo('Vision Driver', false).src, null);
  assert.equal(getDriverVisualInfo('Sem Driver', false).badge, 'CIVIL');
  assert.equal(
    getDriverVisualInfo('Desire Driver', true, '/uploads/custom_driver.png').src,
    '/uploads/custom_driver.png',
  );
});

