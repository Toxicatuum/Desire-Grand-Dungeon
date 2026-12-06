import type BetterSqlite3 from 'better-sqlite3';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  SEED_ANNOUNCEMENTS,
  SEED_BUCKLES,
  SEED_CALENDAR,
  SEED_DGP_RULES,
  SEED_ENEMIES,
  SEED_MISSIONS,
} from '../rpg/seedData';
import { DEFAULT_CAMPAIGN_CONFIG, DEFAULT_STREAMER_SETTINGS } from '../rpg/rules';
import type {
  Announcement,
  BuckleItem,
  CalendarEvent,
  CampaignConfig,
  Character,
  ChatChannel,
  ChatMessage,
  CombatSession,
  ConnectionStatus,
  DgpRuleChapter,
  DiceRollRecord,
  EnemyTemplate,
  InventoryEntry,
  Mission,
  NotificationItem,
  SpecialInviteState,
  StreamerOverlaySettings,
  UserRole,
} from '../rpg/types';

export interface DbUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  role: UserRole;
  approved: number;
  status: ConnectionStatus;
  passwordHash: string;
  recoveryCodeHash: string;
  preferencesJson: string;
  createdAt: string;
}

export function resolveDataDir(
  env: NodeJS.ProcessEnv = process.env,
  existsFn: (p: string) => boolean = fs.existsSync,
): string {
  const explicitDir = env.DGD_DATA_DIR?.trim();
  if (explicitDir) {
    return path.resolve(explicitDir);
  }
  const railwayMount = env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (railwayMount) {
    return path.resolve(railwayMount);
  }
  if (existsFn('/app/data')) {
    return '/app/data';
  }
  return path.resolve(process.cwd(), 'data');
}

export const DATA_DIR = resolveDataDir();
export const DB_PATH = process.env.DGD_DB_PATH?.trim()
  ? path.resolve(process.env.DGD_DB_PATH.trim())
  : path.join(DATA_DIR, 'dgd.db');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

type SqliteDatabase = BetterSqlite3.Database;
type SqliteConstructor = typeof BetterSqlite3;

const require = createRequire(import.meta.url);
let _db: SqliteDatabase | null = null;
let dbClosed = false;

export function openDatabase(): SqliteDatabase {
  if (_db && !dbClosed) {
    return _db;
  }

  const dbDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dbDir)) {
    console.log(`[DGD DB] Criando diretório de dados SQLite: ${dbDir}`);
    fs.mkdirSync(dbDir, { recursive: true });
  }

  try {
    fs.accessSync(dbDir, fs.constants.R_OK | fs.constants.W_OK);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code || 'EACCES';
    throw new Error(
      `Sem permissão de leitura/escrita no diretório SQLite (${dbDir}) [${code}]. Se estiver usando Volume na Railway em /app/data, verifique RAILWAY_RUN_UID=0 ou o Dockerfile como root.`,
    );
  }

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  console.log(`[DGD DB] Carregando módulo nativo better-sqlite3 para ${DB_PATH}...`);
  const Database = require('better-sqlite3') as SqliteConstructor;
  const instance = new Database(DB_PATH);

  try {
    instance.pragma('journal_mode = WAL');
  } catch (walErr) {
    console.warn(
      `[DGD DB WARN] Não foi possível ativar WAL (${(walErr as Error).message}); usando journal_mode=DELETE.`,
    );
    instance.pragma('journal_mode = DELETE');
  }
  instance.pragma('synchronous = NORMAL');
  instance.pragma('busy_timeout = 5000');
  instance.pragma('foreign_keys = ON');

  _db = instance;
  dbClosed = false;
  return instance;
}

export const db: SqliteDatabase = new Proxy({} as SqliteDatabase, {
  get(_target, prop) {
    const instance = openDatabase();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export function closeDatabase(): void {
  if (!_db || dbClosed) return;
  dbClosed = true;
  try {
    _db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // Ignore checkpoint errors during shutdown
  }
  try {
    _db.close();
  } catch {
    // Ignore double-close errors
  }
  _db = null;
}

export function initDatabase() {
  const database = openDatabase();
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      avatar_url TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('mestre', 'admin', 'jogador')),
      approved INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'online',
      password_hash TEXT NOT NULL,
      recovery_code_hash TEXT NOT NULL DEFAULT '',
      preferences_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pendente',
      temp_code_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS campaign_state (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT,
      is_npc INTEGER NOT NULL DEFAULT 0,
      is_rider_npc INTEGER NOT NULL DEFAULT 0,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS buckles (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id TEXT PRIMARY KEY,
      character_id TEXT NOT NULL,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS missions (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enemies (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rules_chapters (
      id TEXT PRIMARY KEY,
      order_index INTEGER NOT NULL,
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      date_iso TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_channels (
      id TEXT PRIMARY KEY,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (channel_id) REFERENCES chat_channels(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dice_rolls (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS obs_tokens (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      token_value TEXT UNIQUE NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  // Cover the ordering/filtering patterns used by the campaign bootstrap and
  // chat/notification feeds. IF NOT EXISTS keeps this safe for existing Railway
  // volumes and makes the migration idempotent.
  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_characters_updated_at
      ON characters(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_inventory_character_updated
      ON inventory(character_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_channel_created
      ON chat_messages(channel_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_created
      ON notifications(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_created
      ON notifications(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_dice_rolls_created
      ON dice_rolls(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created
      ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reset_requests_created
      ON password_reset_requests(created_at DESC);
  `);

  seedInitialDataIfEmpty();
}

function seedInitialDataIfEmpty() {
  const now = new Date().toISOString();

  // Config
  const hasConfig = db.prepare('SELECT 1 FROM campaign_state WHERE key = ?').get('config');
  if (!hasConfig) {
    db.prepare('INSERT INTO campaign_state (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'config',
      JSON.stringify(DEFAULT_CAMPAIGN_CONFIG),
      now,
    );
  }

  // Require master approval flag (default false so invited players can join directly, toggleable by Mestre)
  const hasApprovalSetting = db
    .prepare('SELECT 1 FROM campaign_state WHERE key = ?')
    .get('require_approval');
  if (!hasApprovalSetting) {
    db.prepare('INSERT INTO campaign_state (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'require_approval',
      JSON.stringify({ enabled: false }),
      now,
    );
  }

  // Streamer settings
  const hasStreamer = db.prepare('SELECT 1 FROM campaign_state WHERE key = ?').get('streamer');
  if (!hasStreamer) {
    const initialStreamer: StreamerOverlaySettings = { ...DEFAULT_STREAMER_SETTINGS };
    db.prepare('INSERT INTO campaign_state (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'streamer',
      JSON.stringify(initialStreamer),
      now,
    );
  }

  // Special invite / intro event state
  const hasInvite = db.prepare('SELECT 1 FROM campaign_state WHERE key = ?').get('special_invite');
  if (!hasInvite) {
    const initialInvite: SpecialInviteState = {
      version: 1,
      title: 'Convite Oficial — Desire Grand Prix',
      subtitle: 'Você foi selecionado para o Desire Grand Dungeon.',
      message:
        'A partir deste momento, você é um candidato ao título de Dezashin. Leia as diretrizes iniciais, forje seu Kamen Rider e sele o seu desejo mais verdadeiro no Cartão de Desejo.',
      updatedAt: now,
    };
    db.prepare('INSERT INTO campaign_state (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'special_invite',
      JSON.stringify(initialInvite),
      now,
    );
  }

  // Combat state
  const hasCombat = db.prepare('SELECT 1 FROM campaign_state WHERE key = ?').get('combat');
  if (!hasCombat) {
    const emptyCombat: CombatSession = {
      id: 'combat-default',
      title: 'Arena Desire Grand Prix',
      isActive: false,
      round: 1,
      currentTurnIndex: 0,
      participants: [],
      logs: [],
      startedAt: now,
    };
    db.prepare('INSERT INTO campaign_state (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'combat',
      JSON.stringify(emptyCombat),
      now,
    );
  }

  // Rules
  const ruleCount = db.prepare('SELECT COUNT(*) as c FROM rules_chapters').get() as { c: number };
  if (ruleCount.c === 0) {
    const stmt = db.prepare(
      'INSERT INTO rules_chapters (id, order_index, data_json, updated_at) VALUES (?, ?, ?, ?)',
    );
    for (const ch of SEED_DGP_RULES) {
      stmt.run(ch.id, ch.orderIndex, JSON.stringify(ch), ch.updatedAt);
    }
  }

  // Buckles
  const buckleCount = db.prepare('SELECT COUNT(*) as c FROM buckles').get() as { c: number };
  if (buckleCount.c === 0) {
    const stmt = db.prepare('INSERT INTO buckles (id, data_json, created_at) VALUES (?, ?, ?)');
    for (const b of SEED_BUCKLES) {
      stmt.run(b.id, JSON.stringify(b), now);
    }
  }

  // Enemies
  const enemyCount = db.prepare('SELECT COUNT(*) as c FROM enemies').get() as { c: number };
  if (enemyCount.c === 0) {
    const stmt = db.prepare('INSERT INTO enemies (id, data_json, created_at) VALUES (?, ?, ?)');
    for (const e of SEED_ENEMIES) {
      stmt.run(e.id, JSON.stringify(e), now);
    }
  }

  // Announcements
  const annCount = db.prepare('SELECT COUNT(*) as c FROM announcements').get() as { c: number };
  if (annCount.c === 0) {
    const stmt = db.prepare('INSERT INTO announcements (id, data_json, created_at) VALUES (?, ?, ?)');
    for (const a of SEED_ANNOUNCEMENTS) {
      stmt.run(a.id, JSON.stringify(a), a.createdAt);
    }
  }

  // Missions
  const misCount = db.prepare('SELECT COUNT(*) as c FROM missions').get() as { c: number };
  if (misCount.c === 0) {
    const stmt = db.prepare('INSERT INTO missions (id, data_json, created_at) VALUES (?, ?, ?)');
    for (const m of SEED_MISSIONS) {
      stmt.run(m.id, JSON.stringify(m), m.createdAt);
    }
  }

  // Calendar
  const calCount = db.prepare('SELECT COUNT(*) as c FROM calendar_events').get() as { c: number };
  if (calCount.c === 0) {
    const stmt = db.prepare('INSERT INTO calendar_events (id, data_json, date_iso) VALUES (?, ?, ?)');
    for (const c of SEED_CALENDAR) {
      stmt.run(c.id, JSON.stringify(c), c.dateIso);
    }
  }

  // Default Group Channel
  const chanCount = db.prepare('SELECT COUNT(*) as c FROM chat_channels').get() as { c: number };
  if (chanCount.c === 0) {
    const generalChannel: ChatChannel = {
      id: 'channel-dgp-geral',
      name: 'Canal Geral do DGP',
      type: 'group',
      participantUserIds: [],
      createdAt: now,
    };
    db.prepare('INSERT INTO chat_channels (id, data_json, created_at) VALUES (?, ?, ?)').run(
      generalChannel.id,
      JSON.stringify(generalChannel),
      now,
    );
  }

  // Seed 2 official campaign NPCs (non-user characters so Ranking & Narrativa look populated out-of-the-box)
  const charCount = db.prepare('SELECT COUNT(*) as c FROM characters').get() as { c: number };
  if (charCount.c === 0) {
    const npcNavigator: Character = {
      id: 'npc-tsumuri',
      ownerUserId: null,
      isNpc: true,
      isRiderNpc: false,
      category: 'admin_dgp',
      archived: false,
      name: 'Tsumuri',
      civilName: 'Tsumuri',
      age: 20,
      description: 'Guia oficial do Desire Grand Prix encarregada de orientar os Riders.',
      personality: 'Formal, serena e leal às regras do DGP.',
      backstory: 'Navegadora designada para acompanhar a temporada atual.',
      civilAvatarUrl: '',
      riderName: 'Navegadora DGP',
      riderMotif: 'Cisne',
      riderColor: '#D4AF37',
      riderAvatarUrl: '',
      idCoreSymbol: 'DGP',
      driver: 'Vision Driver',
      dgpRoleOrTitle: 'Navegadora Oficial do DGP',
      visualIdentityNotes: 'Traje formal preto e branco do staff DGP.',
      specialInfo: 'Entrega Drivers, Desire Cards e comunica regras das rodadas.',
      status: 'inativo',
      score: 0,
      isTransformed: false,
      activeFormId: 'base',
      civilAttributes: { mental: 4, fisico: 1, agilidade: 3, foco: 4 },
      forms: [],
      pvCurrent: 12,
      peCurrent: 13,
      abilities: [],
      equipments: ['Spider Phone DGP'],
      wishSubmitted: false,
      secretMasterNotes: 'Guia neutra controlada pelo Mestre.',
      history: [],
      updatedAt: now,
    };

    const npcRiderBuffa: Character = {
      id: 'npc-rider-buffa',
      ownerUserId: null,
      isNpc: true,
      isRiderNpc: true,
      category: 'rider_npc',
      archived: false,
      name: 'Michinaga Azuma (NPC)',
      civilName: 'Michinaga Azuma',
      age: 21,
      description: 'Rider rival focado em superar todos os demais competidores.',
      personality: 'Direto, implacável e determinado.',
      backstory: 'Sobrevivente de edições anteriores do torneio.',
      civilAvatarUrl: '',
      riderName: 'Kamen Rider Buffa',
      riderMotif: 'Búfalo',
      riderColor: '#9333EA',
      riderAvatarUrl: '',
      idCoreSymbol: 'Búfalo',
      driver: 'Desire Driver',
      status: 'ativo',
      score: 120,
      isTransformed: true,
      activeFormId: 'form-zombie',
      civilAttributes: { mental: 2, fisico: 4, agilidade: 3, foco: 2 },
      forms: [
        {
          id: 'form-zombie',
          name: 'Zombie Form',
          bonuses: { mental: 0, fisico: 2, agilidade: 1, foco: 1 },
          equippedBuckleIds: [],
          notes: 'Forma inicial de combate pesado.',
        },
      ],
      pvCurrent: 22,
      peCurrent: 11,
      abilities: [
        {
          id: 'ab-buffa-rk',
          name: 'Zombie Strike (Rider Kick)',
          category: 'Técnica de Combate',
          actionType: 'Principal',
          peCost: 2,
          damage: 7,
          range: 'Perto',
          testAttribute: 'fisico',
          description: 'Golpe finalizador pesado em combate próximo.',
          isRiderKick: true,
        },
      ],
      equipments: ['Desire Driver', 'Zombie Breaker'],
      wish: 'O poder para esmagar todos os Kamen Riders.',
      wishSubmitted: true,
      wishAdminNotes: 'Rival clássico para introduzir pressão nas missões.',
      secretMasterNotes: 'NPC Rider administrado pelo Mestre.',
      history: [],
      updatedAt: now,
    };

    const insertChar = db.prepare(
      'INSERT INTO characters (id, owner_user_id, is_npc, is_rider_npc, data_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    insertChar.run(npcNavigator.id, null, 1, 0, JSON.stringify(npcNavigator), now);
    insertChar.run(npcRiderBuffa.id, null, 1, 1, JSON.stringify(npcRiderBuffa), now);
  }

  // Ensure at least one OBS token exists
  const obsCount = db.prepare('SELECT COUNT(*) as c FROM obs_tokens').get() as { c: number };
  if (obsCount.c === 0) {
    const token = crypto.randomBytes(20).toString('hex');
    db.prepare(
      'INSERT INTO obs_tokens (id, label, token_value, is_active, created_at) VALUES (?, ?, ?, 1, ?)',
    ).run('obs-primary', 'OBS Studio Principal', token, now);
  }
}

export function getState<T>(key: string, fallback: T): T {
  const row = db.prepare('SELECT value_json FROM campaign_state WHERE key = ?').get(key) as
    | { value_json: string }
    | undefined;
  if (!row) return fallback;
  return JSON.parse(row.value_json) as T;
}

export function setState<T>(key: string, value: T): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO campaign_state (key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
  ).run(key, JSON.stringify(value), now);
}

export function appendAuditLog(actorName: string, action: string, details: string): void {
  const id = `log-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO audit_logs (id, actor_name, action, details, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(id, actorName, action, details, now);
}

export function listCharacters(): Character[] {
  const rows = db.prepare('SELECT data_json FROM characters ORDER BY updated_at DESC').all() as Array<{
    data_json: string;
  }>;
  return rows.map((r) => JSON.parse(r.data_json) as Character);
}

export function getCharacterById(id: string): Character | null {
  const row = db.prepare('SELECT data_json FROM characters WHERE id = ?').get(id) as
    | { data_json: string }
    | undefined;
  return row ? (JSON.parse(row.data_json) as Character) : null;
}

export function saveCharacter(char: Character): void {
  const now = new Date().toISOString();
  char.updatedAt = now;
  db.prepare(
    `INSERT INTO characters (id, owner_user_id, is_npc, is_rider_npc, data_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       owner_user_id = excluded.owner_user_id,
       is_npc = excluded.is_npc,
       is_rider_npc = excluded.is_rider_npc,
       data_json = excluded.data_json,
       updated_at = excluded.updated_at`,
  ).run(
    char.id,
    char.ownerUserId,
    char.isNpc ? 1 : 0,
    char.isRiderNpc ? 1 : 0,
    JSON.stringify(char),
    now,
  );
}

export function listBuckles(): BuckleItem[] {
  const rows = db.prepare('SELECT data_json FROM buckles ORDER BY created_at DESC').all() as Array<{
    data_json: string;
  }>;
  return rows.map((r) => JSON.parse(r.data_json) as BuckleItem);
}

export function listMissions(): Mission[] {
  const rows = db.prepare('SELECT data_json FROM missions ORDER BY created_at DESC').all() as Array<{
    data_json: string;
  }>;
  return rows.map((r) => JSON.parse(r.data_json) as Mission);
}

export function listEnemies(): EnemyTemplate[] {
  const rows = db.prepare('SELECT data_json FROM enemies ORDER BY created_at ASC').all() as Array<{
    data_json: string;
  }>;
  return rows.map((r) => JSON.parse(r.data_json) as EnemyTemplate);
}

export function listRules(): DgpRuleChapter[] {
  const rows = db
    .prepare('SELECT data_json FROM rules_chapters ORDER BY order_index ASC')
    .all() as Array<{ data_json: string }>;
  return rows.map((r) => JSON.parse(r.data_json) as DgpRuleChapter);
}

export function listAnnouncements(): Announcement[] {
  const rows = db
    .prepare('SELECT data_json FROM announcements ORDER BY created_at DESC')
    .all() as Array<{ data_json: string }>;
  return rows.map((r) => JSON.parse(r.data_json) as Announcement);
}

export function listCalendarEvents(): CalendarEvent[] {
  const rows = db
    .prepare('SELECT data_json FROM calendar_events ORDER BY date_iso ASC')
    .all() as Array<{ data_json: string }>;
  return rows.map((r) => JSON.parse(r.data_json) as CalendarEvent);
}

export function listInventory(characterId?: string): InventoryEntry[] {
  const rows = characterId
    ? (db
        .prepare('SELECT data_json FROM inventory WHERE character_id = ? ORDER BY updated_at DESC')
        .all(characterId) as Array<{ data_json: string }>)
    : (db.prepare('SELECT data_json FROM inventory ORDER BY updated_at DESC').all() as Array<{
        data_json: string;
      }>);
  return rows.map((r) => JSON.parse(r.data_json) as InventoryEntry);
}

export function listChannelsForUser(userId: string, role: UserRole): ChatChannel[] {
  const rows = db
    .prepare('SELECT data_json FROM chat_channels ORDER BY created_at ASC')
    .all() as Array<{ data_json: string }>;
  const all = rows.map((r) => JSON.parse(r.data_json) as ChatChannel);
  return all.filter(
    (c) => c.type === 'group' || role === 'mestre' || c.participantUserIds.includes(userId),
  );
}

export function listMessages(channelId: string, limit = 100): ChatMessage[] {
  const rows = db
    .prepare(
      'SELECT data_json FROM chat_messages WHERE channel_id = ? ORDER BY created_at DESC LIMIT ?',
    )
    .all(channelId, limit) as Array<{ data_json: string }>;
  return rows.map((r) => JSON.parse(r.data_json) as ChatMessage).reverse();
}

export function listDiceRolls(limit = 60): DiceRollRecord[] {
  const rows = db
    .prepare('SELECT data_json FROM dice_rolls ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<{ data_json: string }>;
  return rows.map((r) => JSON.parse(r.data_json) as DiceRollRecord);
}

export function listNotificationsForUser(userId: string): NotificationItem[] {
  const rows = db
    .prepare(
      'SELECT data_json FROM notifications WHERE user_id IS NULL OR user_id = ? ORDER BY created_at DESC LIMIT 80',
    )
    .all(userId) as Array<{ data_json: string }>;
  return rows.map((r) => JSON.parse(r.data_json) as NotificationItem);
}

export function createNotification(item: Omit<NotificationItem, 'id' | 'isRead' | 'createdAt'>): NotificationItem {
  const full: NotificationItem = {
    id: `notif-${crypto.randomUUID()}`,
    isRead: false,
    createdAt: new Date().toISOString(),
    ...item,
  };
  db.prepare(
    'INSERT INTO notifications (id, user_id, data_json, created_at) VALUES (?, ?, ?, ?)',
  ).run(full.id, full.userId, JSON.stringify(full), full.createdAt);
  return full;
}
