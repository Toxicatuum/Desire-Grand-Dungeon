import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import compression from 'compression';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import {
  appendAuditLog,
  closeDatabase,
  createNotification,
  DATA_DIR,
  db,
  DB_PATH,
  getCharacterById,
  getState,
  initDatabase,
  listAnnouncements,
  listBuckles,
  listCalendarEvents,
  listChannelsForUser,
  listCharacters,
  listDiceRolls,
  listEnemies,
  listInventory,
  listMessages,
  listMissions,
  listNotificationsForUser,
  listRules,
  saveCharacter,
  setState,
  UPLOADS_DIR,
} from './src/server/db';
import {
  clearSessionCookie,
  createSession,
  getConfiguredMasterPasscode,
  hashPassword,
  hasAnyMaster,
  isSafeUploadFilename,
  isValidImageSrc,
  mapDbUser,
  parseCookieHeader,
  requireAuth,
  requireMaster,
  resolveUserFromToken,
  revokeSession,
  setSessionCookie,
  toPublicUser,
  validateObsToken,
  verifyMasterPasscode,
  verifyPassword,
  type AuthedRequest,
} from './src/server/auth';
import {
  applyTurnPeRecovery,
  calculateDerivedStats,
  DEFAULT_CAMPAIGN_CONFIG,
  DEFAULT_STREAMER_SETTINGS,
  getCharacterStats,
  getEffectiveAttributes,
  normalizeAttributes,
  normalizeFormBonuses,
  normalizeStreamerSettings,
  resolveCharacterCategory,
  sanitizeCharacterForObs,
  sanitizeCharacterForViewer,
  sanitizeMissionForObs,
  sortCombatParticipants,
  validateCreationAbilities,
  validateDriverForRole,
} from './src/rpg/rules';
import type {
  Announcement,
  BuckleItem,
  CalendarEvent,
  CampaignConfig,
  Character,
  CharacterCategory,
  ChatChannel,
  ChatMessage,
  CombatParticipant,
  CombatSession,
  DgpRuleChapter,
  DiceRollRecord,
  EnemyTemplate,
  InventoryEntry,
  Mission,
  SpecialInviteState,
  StreamerOverlaySettings,
  UserRole,
} from './src/rpg/types';

process.on('uncaughtException', (err) => {
  console.error('[DGD FATAL] Exceção não tratada durante inicialização/execução:', err?.stack || err?.message || err);
  closeDatabase();
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.stack || reason.message : String(reason);
  console.error('[DGD FATAL] Promise rejeitada sem tratamento:', msg);
  closeDatabase();
  process.exit(1);
});

const app = express();
app.set('trust proxy', 1);
// Compress JSON and static text assets to reduce transfer time for all campaign members.
app.use(compression({ threshold: 1024 }));
app.use(express.json({ limit: '10mb' }));

// Lightweight API timing diagnostics. This adds no database writes and lets
// Railway logs reveal slow routes and unusually large JSON responses.
app.use('/api', (req, res, next) => {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const responseBytes = Number(res.getHeader('content-length') || 0);
    if (durationMs >= 80 || req.path === '/state') {
      console.info(
        `[DGD PERF] ${req.method} ${req.path} ${res.statusCode} ${durationMs.toFixed(1)}ms ${responseBytes}B`,
      );
    }
  });
  next();
});

// CORS hardening: no wildcard on authenticated endpoints
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

interface SocketClient {
  ws: WebSocket;
  kind: 'user' | 'obs';
  userId?: string;
  role?: UserRole;
  obsToken?: string;
  isAlive: boolean;
}

const clients = new Set<SocketClient>();

const wsHeartbeat = setInterval(() => {
  for (const client of clients) {
    if (!client.isAlive) {
      clients.delete(client);
      try {
        client.ws.terminate();
      } catch {
        // Ignore terminate error
      }
      continue;
    }
    client.isAlive = false;
    try {
      client.ws.ping();
    } catch {
      clients.delete(client);
    }
  }
}, 30_000);
wsHeartbeat.unref?.();

function broadcastEvent(
  event: string,
  payload: unknown,
  options?: {
    targetUserIds?: string[];
    rolesOnly?: UserRole[];
    includeObs?: boolean;
  },
) {
  const raw = JSON.stringify({ event, payload });
  for (const client of clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.kind === 'obs') {
      if (options?.includeObs) {
        client.ws.send(raw);
      }
      continue;
    }
    if (options?.rolesOnly && (!client.role || !options.rolesOnly.includes(client.role))) {
      continue;
    }
    if (
      options?.targetUserIds &&
      (!client.userId || !options.targetUserIds.includes(client.userId))
    ) {
      continue;
    }
    client.ws.send(raw);
  }
}

function broadcastCharacterUpdated(char: Character) {
  // Build each permission-specific payload once, then reuse the serialized
  // message for every connected client with the same role.
  const messagesByRole = new Map<UserRole, string>();
  let obsMessage: string | null = null;

  for (const client of clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;

    if (client.kind === 'obs') {
      if (!obsMessage) {
        obsMessage = JSON.stringify({
          event: 'character:update',
          payload: sanitizeCharacterForObs(char),
        });
      }
      client.ws.send(obsMessage);
      continue;
    }

    const role: UserRole = client.role ?? 'jogador';
    let message = messagesByRole.get(role);
    if (!message) {
      message = JSON.stringify({
        event: 'character:update',
        payload: sanitizeCharacterForViewer(char, role),
      });
      messagesByRole.set(role, message);
    }
    client.ws.send(message);
  }
}

function buildObsSnapshot() {
  const streamer = normalizeStreamerSettings(
    getState<Partial<StreamerOverlaySettings>>('streamer', DEFAULT_STREAMER_SETTINGS),
  );
  const config = getState<CampaignConfig>('config', DEFAULT_CAMPAIGN_CONFIG);
  const combat = getState<CombatSession>('combat', {
    id: 'combat-default',
    title: 'Arena DGP',
    isActive: false,
    round: 1,
    currentTurnIndex: 0,
    participants: [],
    logs: [],
    startedAt: new Date().toISOString(),
  });
  const characters = listCharacters()
    .filter((c) => {
      if (c.archived) return false;
      const cat = resolveCharacterCategory(c);
      return !c.isNpc || c.isRiderNpc || cat === 'rider_npc' || cat === 'supporter' || cat === 'admin_dgp';
    })
    .map((c) => sanitizeCharacterForObs(c));
  const buckles = listBuckles();
  const missions = listMissions()
    .map((m) => sanitizeMissionForObs(m))
    .filter((m): m is Mission => m !== null);
  const announcements = listAnnouncements().slice(0, 6);
  const diceRolls = listDiceRolls(20).filter(
    (d) => d.approvedForObs || streamer.autoShowDiceOnRoll,
  );
  return {
    config: { campaignName: config.campaignName, seasonTitle: config.seasonTitle },
    streamer,
    combat,
    characters,
    buckles,
    missions,
    announcements,
    diceRolls,
  };
}

function broadcastObsState() {
  const snapshot = buildObsSnapshot();
  broadcastEvent('obs:sync', snapshot, { includeObs: true, rolesOnly: ['mestre'] });
}

server.on('upgrade', (request, socket, head) => {
  socket.on('error', () => {
    try {
      socket.destroy();
    } catch {
      // Ignore socket error
    }
  });

  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }
  const obsToken = url.searchParams.get('obsToken') || undefined;
  if (obsToken) {
    if (!validateObsToken(obsToken)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      const client: SocketClient = { ws, kind: 'obs', obsToken, isAlive: true };
      clients.add(client);
      ws.on('pong', () => {
        client.isAlive = true;
      });
      ws.on('error', () => {
        clients.delete(client);
      });
      ws.send(JSON.stringify({ event: 'obs:sync', payload: buildObsSnapshot() }));
      ws.on('close', () => {
        clients.delete(client);
      });
    });
    return;
  }

  const cookies = parseCookieHeader(request.headers.cookie);
  const queryToken = url.searchParams.get('token');
  const rawToken = queryToken || cookies.dgd_session || null;
  const user = resolveUserFromToken(rawToken);
  if (!user || (user.approved !== 1 && user.role !== 'mestre')) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(request, socket, head, (ws) => {
    const client: SocketClient = {
      ws,
      kind: 'user',
      userId: user.id,
      role: user.role,
      isAlive: true,
    };
    clients.add(client);
    ws.on('pong', () => {
      client.isAlive = true;
    });
    ws.on('error', () => {
      clients.delete(client);
    });
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run('online', user.id);
    broadcastEvent('presence:update', { userId: user.id, status: 'online' });
    ws.on('close', () => {
      clients.delete(client);
    });
  });
});

app.get('/api/health', (_req, res) => {
  try {
    db.prepare('SELECT 1').get();
    res.json({
      ok: true,
      status: 'healthy',
      database: 'sqlite',
      uptimeSeconds: Math.floor(process.uptime()),
    });
  } catch {
    res.status(503).json({ ok: false, status: 'unhealthy' });
  }
});

// ================= PERSISTENT VOLUME UPLOADS (/uploads) =================

function detectImageExtension(mimeType: string, buf: Buffer): { ext: string; mime: string } | null {
  const lower = mimeType.toLowerCase();
  if (
    lower === 'image/png' &&
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    (lower === 'image/jpeg' || lower === 'image/jpg') &&
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    lower === 'image/gif' &&
    buf.length >= 6 &&
    buf.subarray(0, 4).toString('ascii') === 'GIF8'
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  if (
    lower === 'image/webp' &&
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!isSafeUploadFilename(filename)) {
    res.status(400).json({ error: 'Nome de arquivo inválido.' });
    return;
  }
  const filePath = path.join(UPLOADS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Imagem não encontrada.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=2592000');
  res.sendFile(filePath);
});

app.post('/api/uploads/image', requireAuth, (req: AuthedRequest, res) => {
  const raw = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(raw);
  if (!match) {
    res.status(400).json({
      error: 'Formato inválido. Envie apenas imagens PNG, JPG, JPEG, WEBP ou GIF.',
    });
    return;
  }
  const mimeType = match[1].toLowerCase();
  const base64Payload = match[2];
  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    res.status(400).json({
      error: 'Tamanho de imagem inválido. Limite máximo: 5 MB.',
    });
    return;
  }
  const verified = detectImageExtension(mimeType, buffer);
  if (!verified) {
    res.status(400).json({
      error: 'O conteúdo do arquivo não corresponde a uma imagem PNG, JPG, WEBP ou GIF válida.',
    });
    return;
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const filename = `${crypto.randomUUID()}.${verified.ext}`;
  const targetPath = path.join(UPLOADS_DIR, filename);
  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, targetPath);

  res.status(201).json({
    url: `/uploads/${filename}`,
    mimeType: verified.mime,
    size: buffer.length,
  });
});

// ================= AUTH & FIRST-RUN SETUP =================

app.get('/api/auth/status', (req, res) => {
  const requireApproval = getState<{ enabled: boolean }>('require_approval', { enabled: false });
  const cookies = parseCookieHeader(req.headers.cookie);
  const authHeader = req.headers.authorization;
  const rawToken =
    (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null) ||
    cookies.dgd_session ||
    null;
  const user = resolveUserFromToken(rawToken);
  const isAuthorized = Boolean(user && (user.approved === 1 || user.role === 'mestre'));
  const pendingApproval = Boolean(user && !isAuthorized);
  res.json({
    hasMaster: hasAnyMaster(),
    requireApproval: requireApproval.enabled,
    masterPasscodeConfigured: Boolean(getConfiguredMasterPasscode()),
    authenticated: isAuthorized,
    pendingApproval,
    token: isAuthorized ? rawToken : null,
  });
});

app.post('/api/auth/bootstrap-master', (req, res) => {
  if (hasAnyMaster()) {
    res.status(409).json({ error: 'O Mestre da campanha já foi configurado.' });
    return;
  }
  const { username, email, displayName, password, envPasscode } = req.body ?? {};
  if (!verifyMasterPasscode(envPasscode)) {
    res.status(403).json({
      error:
        'Código de acesso do Mestre inválido. Verifique o segredo DGD_MASTER_PASSCODE / GD_MASTER_PASSCODE configurado no servidor.',
    });
    return;
  }
  if (
    typeof username !== 'string' ||
    username.trim().length < 3 ||
    typeof email !== 'string' ||
    !email.includes('@') ||
    typeof password !== 'string' ||
    password.length < 6
  ) {
    res.status(400).json({
      error: 'Informe nome de usuário (mín. 3), e-mail válido e senha (mín. 6 caracteres).',
    });
    return;
  }

  const userId = `user-${crypto.randomUUID()}`;
  const recoveryCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const now = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO users (id, username, email, display_name, avatar_url, role, approved, status, password_hash, recovery_code_hash, preferences_json, created_at)
       VALUES (?, ?, ?, ?, '', 'mestre', 1, 'online', ?, ?, '{}', ?)`,
    ).run(
      userId,
      username.trim().toLowerCase(),
      email.trim().toLowerCase(),
      (typeof displayName === 'string' && displayName.trim()) || username.trim(),
      hashPassword(password),
      hashPassword(recoveryCode),
      now,
    );
  } catch {
    res.status(400).json({ error: 'Usuário ou e-mail já cadastrado.' });
    return;
  }

  const rawToken = createSession(userId);
  setSessionCookie(res, rawToken);
  appendAuditLog(username.trim(), 'BOOTSTRAP_MESTRE', 'Conta principal do Mestre criada.');
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
    string,
    unknown
  >;
  res.status(201).json({
    user: toPublicUser(mapDbUser(userRow)),
    token: rawToken,
    recoveryCode,
  });
});

app.post('/api/auth/register', (req, res) => {
  const { username, email, displayName, password } = req.body ?? {};
  if (
    typeof username !== 'string' ||
    username.trim().length < 3 ||
    typeof email !== 'string' ||
    !email.includes('@') ||
    typeof password !== 'string' ||
    password.length < 6
  ) {
    res.status(400).json({
      error: 'Preencha usuário (mín. 3 letras), e-mail válido e senha (mín. 6 caracteres).',
    });
    return;
  }
  const cleanUser = username.trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT 1 FROM users WHERE username = ? OR email = ?')
    .get(cleanUser, cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'Nome de usuário ou e-mail já está em uso.' });
    return;
  }

  const requireApproval = getState<{ enabled: boolean }>('require_approval', { enabled: false });
  const approved = requireApproval.enabled ? 0 : 1;
  const userId = `user-${crypto.randomUUID()}`;
  const recoveryCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, username, email, display_name, avatar_url, role, approved, status, password_hash, recovery_code_hash, preferences_json, created_at)
     VALUES (?, ?, ?, ?, '', 'jogador', ?, 'online', ?, ?, '{}', ?)`,
  ).run(
    userId,
    cleanUser,
    cleanEmail,
    (typeof displayName === 'string' && displayName.trim()) || username.trim(),
    approved,
    hashPassword(password),
    hashPassword(recoveryCode),
    now,
  );

  appendAuditLog(cleanUser, 'CADASTRO_JOGADOR', `Novo participante cadastrado (${cleanEmail}).`);
  createNotification({
    userId: null,
    category: 'sistema',
    title: 'Novo participante registrado no DGP',
    body: `${(typeof displayName === 'string' && displayName.trim()) || username.trim()} ingressou no sistema.`,
  });

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
    string,
    unknown
  >;
  const pubUser = toPublicUser(mapDbUser(userRow));

  if (!approved) {
    res.status(201).json({
      pendingApproval: true,
      recoveryCode,
      message: 'Cadastro realizado! Aguarde a aprovação do Mestre para acessar o sistema.',
    });
    return;
  }

  const rawToken = createSession(userId);
  setSessionCookie(res, rawToken);
  res.status(201).json({ user: pubUser, token: rawToken, recoveryCode });
});

app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body ?? {};
  if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier || !password) {
    res.status(400).json({ error: 'Informe usuário/e-mail e senha.' });
    return;
  }
  const cleanId = identifier.trim().toLowerCase();
  const row = db
    .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
    .get(cleanId, cleanId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(401).json({ error: 'Credenciais inválidas.' });
    return;
  }
  const user = mapDbUser(row);
  const configuredPass = getConfiguredMasterPasscode();
  const masterEnvMatch =
    user.role === 'mestre' && Boolean(configuredPass) && verifyMasterPasscode(password);

  if (!masterEnvMatch && !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Credenciais inválidas.' });
    return;
  }
  if (user.approved !== 1 && user.role !== 'mestre') {
    res.status(403).json({ error: 'Sua conta ainda aguarda aprovação do Mestre.' });
    return;
  }

  db.prepare('UPDATE users SET status = ? WHERE id = ?').run('online', user.id);
  const rawToken = createSession(user.id);
  setSessionCookie(res, rawToken);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<
    string,
    unknown
  >;
  res.json({ user: toPublicUser(mapDbUser(updated)), token: rawToken });
});

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  const cookies = parseCookieHeader(req.headers.cookie);
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : cookies.dgd_session;
  if (token) {
    const user = resolveUserFromToken(token);
    if (user) {
      db.prepare('UPDATE users SET status = ? WHERE id = ?').run('offline', user.id);
      broadcastEvent('presence:update', { userId: user.id, status: 'offline' });
    }
    revokeSession(token);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: toPublicUser(req.authUser!), token: req.authToken });
});

app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const { displayName, avatarUrl, status, preferences } = req.body ?? {};
  if (typeof avatarUrl === 'string' && !isValidImageSrc(avatarUrl)) {
    res.status(400).json({ error: 'URL ou formato de avatar inválido.' });
    return;
  }
  const nextDisplayName =
    typeof displayName === 'string' && displayName.trim().length > 0
      ? displayName.trim().slice(0, 60)
      : user.displayName;
  const nextAvatar = typeof avatarUrl === 'string' ? avatarUrl : user.avatarUrl;
  const allowedStatuses = ['online', 'ausente', 'em_missao', 'offline'];
  const nextStatus = allowedStatuses.includes(status) ? status : user.status;
  let nextPrefs = {};
  try {
    nextPrefs = { ...JSON.parse(user.preferencesJson), ...(preferences || {}) };
  } catch {
    nextPrefs = preferences || {};
  }

  db.prepare(
    'UPDATE users SET display_name = ?, avatar_url = ?, status = ?, preferences_json = ? WHERE id = ?',
  ).run(nextDisplayName, nextAvatar, nextStatus, JSON.stringify(nextPrefs), user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<
    string,
    unknown
  >;
  const pub = toPublicUser(mapDbUser(updated));
  broadcastEvent('presence:update', { userId: user.id, status: pub.status, user: pub });
  res.json({ user: pub });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (
    typeof currentPassword !== 'string' ||
    typeof newPassword !== 'string' ||
    newPassword.length < 6
  ) {
    res.status(400).json({ error: 'Informe a senha atual e a nova senha (mín. 6 caracteres).' });
    return;
  }
  if (!verifyPassword(currentPassword, req.authUser!.passwordHash)) {
    res.status(403).json({ error: 'Senha atual incorreta.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    req.authUser!.id,
  );
  res.json({ ok: true });
});

app.post('/api/auth/recover-password', (req, res) => {
  const { identifier, recoveryCode, newPassword } = req.body ?? {};
  if (typeof identifier !== 'string' || !identifier.trim()) {
    res.status(400).json({ error: 'Informe seu usuário ou e-mail.' });
    return;
  }
  const clean = identifier.trim().toLowerCase();
  const row = db
    .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
    .get(clean, clean) as Record<string, unknown> | undefined;
  if (!row) {
    res.json({
      requested: true,
      message: 'Se a conta existir, a solicitação foi registrada para o Mestre.',
    });
    return;
  }
  const user = mapDbUser(row);
  if (typeof recoveryCode === 'string' && recoveryCode.trim() && typeof newPassword === 'string') {
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Nova senha deve ter no mínimo 6 caracteres.' });
      return;
    }
    const validRecovery = verifyPassword(recoveryCode.trim().toUpperCase(), user.recoveryCodeHash);
    // Also check pending master-issued reset code
    const pendingReset = db
      .prepare(
        "SELECT id, temp_code_hash FROM password_reset_requests WHERE user_id = ? AND status = 'emitido' ORDER BY created_at DESC LIMIT 1",
      )
      .get(user.id) as { id: string; temp_code_hash: string } | undefined;
    const validTemp =
      pendingReset && verifyPassword(recoveryCode.trim().toUpperCase(), pendingReset.temp_code_hash);

    if (!validRecovery && !validTemp) {
      res.status(403).json({ error: 'Código de recuperação inválido.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(newPassword),
      user.id,
    );
    if (pendingReset) {
      db.prepare("UPDATE password_reset_requests SET status = 'usado' WHERE id = ?").run(
        pendingReset.id,
      );
    }
    res.json({ ok: true, message: 'Senha redefinida com sucesso! Você já pode entrar.' });
    return;
  }

  // Request reset from Master
  const reqId = `rst-${crypto.randomUUID()}`;
  db.prepare(
    "INSERT INTO password_reset_requests (id, user_id, username, status, temp_code_hash, created_at) VALUES (?, ?, ?, 'pendente', '', ?)",
  ).run(reqId, user.id, user.username, new Date().toISOString());
  createNotification({
    userId: null,
    category: 'sistema',
    title: 'Solicitação de Recuperação de Senha',
    body: `O usuário ${user.username} solicitou redefinição de senha no Painel do Mestre.`,
  });
  res.json({
    requested: true,
    message:
      'Solicitação enviada ao Mestre da campanha. Você também pode usar seu código de recuperação pessoal.',
  });
});

// ================= FULL CAMPAIGN STATE =================

app.get('/api/state', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const isMaster = user.role === 'mestre';

  const userRows = db.prepare('SELECT * FROM users ORDER BY created_at ASC').all() as Array<
    Record<string, unknown>
  >;
  const users = userRows.map((r) => {
    const pub = toPublicUser(mapDbUser(r));
    if (!isMaster && pub.id !== user.id) {
      return {
        id: pub.id,
        username: pub.username,
        displayName: pub.displayName,
        avatarUrl: pub.avatarUrl,
        role: pub.role,
        status: pub.status,
      };
    }
    return pub;
  });

  const characters = listCharacters()
    .filter((c) => {
      if (isMaster) return true;
      if (c.archived) return false;
      const cat = resolveCharacterCategory(c);
      return (
        c.ownerUserId === user.id ||
        !c.isNpc ||
        c.isRiderNpc ||
        cat === 'rider_npc' ||
        cat === 'supporter' ||
        cat === 'admin_dgp'
      );
    })
    .map((c) => sanitizeCharacterForViewer(c, user.role));

  const missions = listMissions().filter(
    (m) =>
      isMaster ||
      (m.revealedToPlayers && m.status !== 'oculta') ||
      characters.some((c) => c.ownerUserId === user.id && m.assignedCharacterIds.includes(c.id)),
  );

  const channels = listChannelsForUser(user.id, user.role);
  const messagesByChannel: Record<string, ChatMessage[]> = {};
  for (const ch of channels) {
    messagesByChannel[ch.id] = listMessages(ch.id, 100);
  }

  const combat = getState<CombatSession>('combat', {
    id: 'combat-default',
    title: 'Arena DGP',
    isActive: false,
    round: 1,
    currentTurnIndex: 0,
    participants: [],
    logs: [],
    startedAt: new Date().toISOString(),
  });

  const streamer = normalizeStreamerSettings(
    getState<Partial<StreamerOverlaySettings>>('streamer', DEFAULT_STREAMER_SETTINGS),
  );

  const specialInvite = getState<SpecialInviteState>('special_invite', {
    version: 1,
    title: 'Convite Oficial — Desire Grand Prix',
    subtitle: 'Você foi selecionado para o Desire Grand Dungeon.',
    message:
      'A partir deste momento, você é um candidato ao título de Dezashin. Leia as diretrizes iniciais, forje seu Kamen Rider e sele o seu desejo mais verdadeiro no Cartão de Desejo.',
    updatedAt: new Date().toISOString(),
  });

  const obsTokens = isMaster
    ? (db.prepare('SELECT id, label, token_value, is_active, created_at FROM obs_tokens').all() as Array<{
        id: string;
        label: string;
        token_value: string;
        is_active: number;
        created_at: string;
      }>)
    : [];

  const auditLogs = isMaster
    ? (db
        .prepare('SELECT id, actor_name, action, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 100')
        .all() as Array<Record<string, unknown>>)
    : [];

  const resetRequests = isMaster
    ? (db
        .prepare('SELECT id, user_id, username, status, created_at FROM password_reset_requests ORDER BY created_at DESC LIMIT 30')
        .all() as Array<Record<string, unknown>>)
    : [];

  const requireApproval = getState<{ enabled: boolean }>('require_approval', { enabled: false });

  res.json({
    user: toPublicUser(user),
    users,
    characters,
    buckles: listBuckles(),
    inventory: listInventory(),
    missions,
    enemies: isMaster ? listEnemies() : listEnemies().map((e) => ({ ...e, notes: '' })),
    rules: listRules(),
    announcements: listAnnouncements(),
    calendarEvents: listCalendarEvents(),
    channels,
    messagesByChannel,
    diceRolls: listDiceRolls(60),
    notifications: listNotificationsForUser(user.id),
    combat,
    config: getState<CampaignConfig>('config', DEFAULT_CAMPAIGN_CONFIG),
    requireApproval: requireApproval.enabled,
    specialInvite,
    streamer,
    obsTokens,
    auditLogs,
    resetRequests,
  });
});

// ================= CHARACTERS & WISH =================

const ALLOWED_CATEGORIES: CharacterCategory[] = [
  'jogador',
  'rider_npc',
  'supporter',
  'admin_dgp',
  'npc_comum',
  'jyamato',
  'inimigo',
  'personalizado',
];

function sanitizeCombatOverrides(raw: unknown) {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const pvMax = Number.isFinite(Number(o.pvMax)) && Number(o.pvMax) >= 1 ? Math.trunc(Number(o.pvMax)) : undefined;
  const peMax = Number.isFinite(Number(o.peMax)) && Number(o.peMax) >= 0 ? Math.trunc(Number(o.peMax)) : undefined;
  const defense = Number.isFinite(Number(o.defense)) && Number(o.defense) >= 1 ? Math.trunc(Number(o.defense)) : undefined;
  const damageNote = typeof o.damageNote === 'string' ? o.damageNote.slice(0, 600) : undefined;
  const rewards = typeof o.rewards === 'string' ? o.rewards.slice(0, 600) : undefined;
  if (pvMax === undefined && peMax === undefined && defense === undefined && !damageNote && !rewards) {
    return undefined;
  }
  return { pvMax, peMax, defense, damageNote, rewards };
}

app.post('/api/characters', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const body = req.body ?? {};
  const isMaster = user.role === 'mestre';
  const requestedCategory: CharacterCategory =
    isMaster && ALLOWED_CATEGORIES.includes(body.category) ? body.category : 'jogador';

  // Non-jogador categories are ALWAYS NPC characters and NEVER create user accounts or grant permissions.
  const isNpc = isMaster && (Boolean(body.isNpc) || requestedCategory !== 'jogador');
  const isRiderNpc = isMaster && (requestedCategory === 'rider_npc' || Boolean(body.isRiderNpc));

  if (!isMaster) {
    // Player or Admin can only create 1 main character for themselves (unless none exists)
    const existingMine = listCharacters().find((c) => c.ownerUserId === user.id && !c.isNpc);
    if (existingMine) {
      res.status(409).json({ error: 'Você já possui um personagem ativo nesta campanha.' });
      return;
    }
  }

  const chosenDriver = body.driver || (isMaster && requestedCategory !== 'rider_npc' && requestedCategory !== 'jogador' ? 'Sem Driver' : 'Desire Driver');
  const driverCheck = validateDriverForRole(user.role, chosenDriver);
  if (!driverCheck.valid) {
    res.status(403).json({ error: driverCheck.reason });
    return;
  }

  const abilities = Array.isArray(body.abilities) ? body.abilities : [];
  if (!isMaster) {
    const abCheck = validateCreationAbilities(user.role, abilities);
    if (!abCheck.valid) {
      res.status(400).json({ error: abCheck.reason });
      return;
    }
  }

  if (
    (body.civilAvatarUrl && !isValidImageSrc(body.civilAvatarUrl)) ||
    (body.riderAvatarUrl && !isValidImageSrc(body.riderAvatarUrl)) ||
    (body.idCoreImageUrl && !isValidImageSrc(body.idCoreImageUrl)) ||
    (body.driverImageUrl && !isValidImageSrc(body.driverImageUrl))
  ) {
    res.status(400).json({ error: 'Formato de imagem inválido.' });
    return;
  }

  const civilAttributes = normalizeAttributes(
    body.civilAttributes || { mental: 1, fisico: 1, agilidade: 1, foco: 1 },
  );
  const combatOverrides = isMaster ? sanitizeCombatOverrides(body.combatOverrides) : undefined;
  const now = new Date().toISOString();
  const baseFormId = 'form-entry';

  const newChar: Character = {
    id: `char-${crypto.randomUUID()}`,
    ownerUserId: isNpc ? null : isMaster && typeof body.ownerUserId === 'string' && body.ownerUserId ? body.ownerUserId : user.id,
    isNpc,
    isRiderNpc,
    category: requestedCategory,
    customCategoryLabel:
      isMaster && requestedCategory === 'personalizado' && typeof body.customCategoryLabel === 'string'
        ? body.customCategoryLabel.trim().slice(0, 50)
        : undefined,
    archived: isMaster ? Boolean(body.archived) : false,
    name: String(body.name || body.civilName || body.riderName || 'Participante').slice(0, 80),
    civilName: String(body.civilName || body.name || 'Participante').slice(0, 80),
    age: Math.max(1, Math.min(999, Number(body.age) || 20)),
    description: String(body.description || '').slice(0, 2000),
    personality: String(body.personality || '').slice(0, 1200),
    backstory: String(body.backstory || '').slice(0, 4000),
    civilAvatarUrl: String(body.civilAvatarUrl || ''),
    riderName: String(body.riderName || body.civilName || body.name || 'Kamen Rider').slice(0, 80),
    riderMotif: String(body.riderMotif || 'Raposa').slice(0, 50),
    riderColor: String(body.riderColor || '#D4AF37').slice(0, 24),
    riderAvatarUrl: String(body.riderAvatarUrl || ''),
    idCoreSymbol: String(body.idCoreSymbol || body.riderMotif || 'DGP').slice(0, 30),
    idCoreImageUrl: typeof body.idCoreImageUrl === 'string' ? body.idCoreImageUrl : undefined,
    driver: chosenDriver,
    driverImageUrl:
      isMaster && typeof body.driverImageUrl === 'string' ? body.driverImageUrl : undefined,
    status:
      isMaster && ['ativo', 'eliminado', 'inativo'].includes(body.status)
        ? body.status
        : requestedCategory === 'supporter' || requestedCategory === 'admin_dgp' || requestedCategory === 'npc_comum'
          ? 'inativo'
          : 'ativo',
    score: isMaster && Number.isFinite(Number(body.score)) ? Number(body.score) : 0,
    isTransformed: false,
    activeFormId: baseFormId,
    civilAttributes,
    forms:
      Array.isArray(body.forms) && body.forms.length > 0
        ? body.forms.map((f: Record<string, unknown>) => ({
            id: String(f.id || `form-${crypto.randomUUID()}`),
            name: String(f.name || 'Entry Form').slice(0, 60),
            bonuses: normalizeFormBonuses(
              (f.bonuses as Character['civilAttributes']) || {
                mental: 0,
                fisico: 0,
                agilidade: 0,
                foco: 0,
              },
            ),
            equippedBuckleIds: Array.isArray(f.equippedBuckleIds)
              ? f.equippedBuckleIds.map(String)
              : [],
            notes: typeof f.notes === 'string' ? f.notes : '',
          }))
        : [
            {
              id: baseFormId,
              name: 'Entry Form',
              bonuses: { mental: 0, fisico: 0, agilidade: 0, foco: 0 },
              equippedBuckleIds: [],
              notes: 'Forma inicial oficial do participante.',
            },
          ],
    pvCurrent: 10,
    peCurrent: 5,
    abilities,
    equipments: Array.isArray(body.equipments)
      ? body.equipments.map(String)
      : chosenDriver === 'Sem Driver'
        ? []
        : [String(chosenDriver), 'Spider Phone'],
    dgpRoleOrTitle:
      isMaster && typeof body.dgpRoleOrTitle === 'string'
        ? body.dgpRoleOrTitle.trim().slice(0, 100)
        : undefined,
    visualIdentityNotes:
      isMaster && typeof body.visualIdentityNotes === 'string'
        ? body.visualIdentityNotes.trim().slice(0, 1200)
        : undefined,
    specialInfo:
      isMaster && typeof body.specialInfo === 'string'
        ? body.specialInfo.trim().slice(0, 2000)
        : undefined,
    supportedRiderIds:
      isMaster && Array.isArray(body.supportedRiderIds)
        ? body.supportedRiderIds.map(String).slice(0, 20)
        : undefined,
    combatOverrides,
    wish: typeof body.wish === 'string' && body.wish.trim() ? body.wish.trim().slice(0, 2500) : undefined,
    wishSubmitted: Boolean(typeof body.wish === 'string' && body.wish.trim()),
    wishAdminNotes: isMaster && typeof body.wishAdminNotes === 'string' ? body.wishAdminNotes : '',
    secretMasterNotes:
      isMaster && typeof body.secretMasterNotes === 'string' ? body.secretMasterNotes : '',
    history: [
      {
        id: `h-${crypto.randomUUID()}`,
        timestamp: now,
        summary: 'Ficha criada e registrada no sistema DGP.',
        actor: user.displayName,
      },
    ],
    updatedAt: now,
  };

  const stats = getCharacterStats(newChar);
  newChar.pvCurrent = stats.pvMax;
  newChar.peCurrent = stats.peMax;

  saveCharacter(newChar);
  appendAuditLog(
    user.displayName,
    'CRIAR_PERSONAGEM',
    `Ficha criada (${requestedCategory}): ${newChar.riderName || newChar.civilName}`,
  );
  broadcastCharacterUpdated(newChar);
  broadcastObsState();

  res.status(201).json({
    character: sanitizeCharacterForViewer(newChar, user.role),
  });
});

app.post('/api/characters/:id/wish', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const char = getCharacterById(req.params.id);
  if (!char) {
    res.status(404).json({ error: 'Personagem não encontrado.' });
    return;
  }
  if (user.role !== 'mestre' && char.ownerUserId !== user.id) {
    res.status(403).json({ error: 'Sem permissão para enviar desejo deste personagem.' });
    return;
  }
  if (char.wishSubmitted && user.role !== 'mestre') {
    res.status(409).json({
      error: 'Seu Desejo já foi selado no Cartão de Desejo e permanece confidencial.',
    });
    return;
  }
  const wishText = String(req.body?.wish || '').trim();
  if (wishText.length < 3) {
    res.status(400).json({ error: 'Escreva seu desejo no Cartão de Desejo antes de confirmar.' });
    return;
  }
  char.wish = wishText.slice(0, 2500);
  char.wishSubmitted = true;
  char.history.unshift({
    id: `h-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    summary: 'Desejo registrado no Cartão de Desejo do DGP.',
    actor: user.displayName,
  });
  saveCharacter(char);
  appendAuditLog(user.displayName, 'DESEJO_REGISTRADO', `Desejo selado para ${char.riderName}.`);
  createNotification({
    userId: null,
    category: 'sistema',
    title: 'Cartão de Desejo Selado',
    body: `${char.riderName} registrou seu Desejo no Desire Grand Prix.`,
  });

  // Only Mestre and Admin sockets receive wish details; players get wishSubmitted=true with wish stripped
  broadcastCharacterUpdated(char);
  res.json({ character: sanitizeCharacterForViewer(char, user.role) });
});

app.patch('/api/characters/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const char = getCharacterById(req.params.id);
  if (!char) {
    res.status(404).json({ error: 'Personagem não encontrado.' });
    return;
  }
  const isMaster = user.role === 'mestre';
  if (!isMaster && char.ownerUserId !== user.id) {
    res.status(403).json({ error: 'Você só pode editar seu próprio personagem.' });
    return;
  }

  const patch = req.body ?? {};
  if (
    (patch.civilAvatarUrl && !isValidImageSrc(patch.civilAvatarUrl)) ||
    (patch.riderAvatarUrl && !isValidImageSrc(patch.riderAvatarUrl)) ||
    (patch.idCoreImageUrl && !isValidImageSrc(patch.idCoreImageUrl)) ||
    (patch.driverImageUrl && !isValidImageSrc(patch.driverImageUrl))
  ) {
    res.status(400).json({ error: 'Formato de imagem inválido.' });
    return;
  }

  if (typeof patch.description === 'string') char.description = patch.description.slice(0, 2000);
  if (typeof patch.personality === 'string') char.personality = patch.personality.slice(0, 1200);
  if (typeof patch.backstory === 'string') char.backstory = patch.backstory.slice(0, 4000);
  if (typeof patch.civilAvatarUrl === 'string') char.civilAvatarUrl = patch.civilAvatarUrl;
  if (typeof patch.riderAvatarUrl === 'string') char.riderAvatarUrl = patch.riderAvatarUrl;
  if (typeof patch.idCoreImageUrl === 'string') char.idCoreImageUrl = patch.idCoreImageUrl;

  if (typeof patch.isTransformed === 'boolean') {
    char.isTransformed = patch.isTransformed;
  }
  if (typeof patch.activeFormId === 'string') {
    if (char.forms.some((f) => f.id === patch.activeFormId)) {
      char.activeFormId = patch.activeFormId;
    }
  }
  if (Array.isArray(patch.forms)) {
    const ownedBuckleIds = new Set(
      listInventory(char.id)
        .map((inv) => inv.buckleId)
        .filter((id): id is string => Boolean(id)),
    );
    const alreadyEquippedIds = new Set(char.forms.flatMap((f) => f.equippedBuckleIds || []));

    char.forms = patch.forms.map((f: Record<string, unknown>) => {
      const requestedBuckles = Array.isArray(f.equippedBuckleIds)
        ? f.equippedBuckleIds.map(String).filter(Boolean)
        : [];
      const sanitizedBuckles = isMaster
        ? requestedBuckles
        : requestedBuckles.filter((bid) => ownedBuckleIds.has(bid) || alreadyEquippedIds.has(bid));
      return {
        id: String(f.id || `form-${crypto.randomUUID()}`),
        name: String(f.name || 'Forma Rider').slice(0, 60),
        bonuses: normalizeFormBonuses(
          (f.bonuses as Character['civilAttributes']) || {
            mental: 0,
            fisico: 0,
            agilidade: 0,
            foco: 0,
          },
        ),
        equippedBuckleIds: sanitizedBuckles,
        notes: typeof f.notes === 'string' ? f.notes.slice(0, 500) : '',
      };
    });
    if (typeof patch.activeFormId === 'string' && char.forms.some((f) => f.id === patch.activeFormId)) {
      char.activeFormId = patch.activeFormId;
    } else if (!char.forms.some((f) => f.id === char.activeFormId) && char.forms[0]) {
      char.activeFormId = char.forms[0].id;
    }
  }

  // Master-only privileged edits
  if (isMaster) {
    if (ALLOWED_CATEGORIES.includes(patch.category)) {
      char.category = patch.category;
      char.isNpc = patch.category !== 'jogador';
      char.isRiderNpc = patch.category === 'rider_npc';
      if (char.isNpc) {
        char.ownerUserId = null;
      }
    }
    if (typeof patch.customCategoryLabel === 'string') {
      char.customCategoryLabel = patch.customCategoryLabel.trim().slice(0, 50);
    }
    if (typeof patch.archived === 'boolean') {
      char.archived = patch.archived;
    }
    if (Number.isFinite(Number(patch.age))) {
      char.age = Math.max(1, Math.min(999, Math.trunc(Number(patch.age))));
    }
    if (typeof patch.name === 'string') char.name = patch.name.slice(0, 80);
    if (typeof patch.civilName === 'string') char.civilName = patch.civilName.slice(0, 80);
    if (typeof patch.riderName === 'string') char.riderName = patch.riderName.slice(0, 80);
    if (typeof patch.riderMotif === 'string') char.riderMotif = patch.riderMotif.slice(0, 50);
    if (typeof patch.riderColor === 'string') char.riderColor = patch.riderColor.slice(0, 24);
    if (typeof patch.idCoreSymbol === 'string') char.idCoreSymbol = patch.idCoreSymbol.slice(0, 30);
    if (typeof patch.driver === 'string') char.driver = patch.driver as Character['driver'];
    if (typeof patch.driverImageUrl === 'string') char.driverImageUrl = patch.driverImageUrl;
    if (patch.status === 'ativo' || patch.status === 'eliminado' || patch.status === 'inativo') {
      char.status = patch.status;
    }
    if (Number.isFinite(Number(patch.score))) char.score = Number(patch.score);
    if (patch.civilAttributes) {
      char.civilAttributes = normalizeAttributes(patch.civilAttributes);
    }
    if (Array.isArray(patch.abilities)) char.abilities = patch.abilities;
    if (Array.isArray(patch.equipments)) char.equipments = patch.equipments.map(String);
    if (typeof patch.dgpRoleOrTitle === 'string') {
      char.dgpRoleOrTitle = patch.dgpRoleOrTitle.slice(0, 100);
    }
    if (typeof patch.visualIdentityNotes === 'string') {
      char.visualIdentityNotes = patch.visualIdentityNotes.slice(0, 1200);
    }
    if (typeof patch.specialInfo === 'string') {
      char.specialInfo = patch.specialInfo.slice(0, 2000);
    }
    if (Array.isArray(patch.supportedRiderIds)) {
      char.supportedRiderIds = patch.supportedRiderIds.map(String).slice(0, 20);
    }
    if (patch.combatOverrides !== undefined) {
      char.combatOverrides = sanitizeCombatOverrides(patch.combatOverrides);
    }
    if (typeof patch.wish === 'string') {
      const trimmed = patch.wish.trim().slice(0, 2500);
      char.wish = trimmed || undefined;
      char.wishSubmitted = Boolean(trimmed);
    }
    if (typeof patch.wishAdminNotes === 'string') {
      char.wishAdminNotes = patch.wishAdminNotes.slice(0, 2000);
    }
    if (typeof patch.secretMasterNotes === 'string') {
      char.secretMasterNotes = patch.secretMasterNotes.slice(0, 3000);
    }
  } else {
    // Players can manage equipments text list and add/edit forms with +4 cap, but cannot self-set score, status, or wish
    if (Array.isArray(patch.equipments)) {
      char.equipments = patch.equipments.map(String).slice(0, 30);
    }
  }

  // Clamp PV and PE against effective current form max (honoring combatOverrides)
  const stats = getCharacterStats(char);
  if (Number.isFinite(Number(patch.pvCurrent))) {
    char.pvCurrent = Math.max(0, Math.min(stats.pvMax, Math.trunc(Number(patch.pvCurrent))));
  } else {
    char.pvCurrent = Math.min(char.pvCurrent, stats.pvMax);
  }
  if (Number.isFinite(Number(patch.peCurrent))) {
    char.peCurrent = Math.max(0, Math.min(stats.peMax, Math.trunc(Number(patch.peCurrent))));
  } else {
    char.peCurrent = Math.min(char.peCurrent, stats.peMax);
  }

  if (typeof patch.historyNote === 'string' && patch.historyNote.trim()) {
    char.history.unshift({
      id: `h-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      summary: patch.historyNote.trim().slice(0, 200),
      actor: user.displayName,
    });
    char.history = char.history.slice(0, 40);
  }

  saveCharacter(char);

  // Sync active combat participant PV/PE/Stats if this character is currently in combat
  const combat = getState<CombatSession | null>('combat', null);
  if (combat && combat.isActive && combat.participants.some((p) => p.sourceType !== 'enemy' && p.sourceId === char.id)) {
    combat.participants = combat.participants.map((p) =>
      p.sourceType !== 'enemy' && p.sourceId === char.id
        ? {
            ...p,
            name: char.civilName || char.name,
            riderName: char.riderName || char.civilName || char.name,
            color: char.riderColor,
            avatarUrl: char.isTransformed
              ? char.riderAvatarUrl || char.civilAvatarUrl
              : char.civilAvatarUrl,
            attributes: stats.effectiveAttributes,
            pvCurrent: char.pvCurrent,
            pvMax: stats.pvMax,
            peCurrent: char.peCurrent,
            peMax: stats.peMax,
            defense: stats.defense,
            isEliminated: char.status === 'eliminado' || char.pvCurrent <= 0,
          }
        : p,
    );
    setState('combat', combat);
    broadcastEvent('combat:update', combat, { includeObs: true });
  }

  broadcastCharacterUpdated(char);
  broadcastObsState();
  res.json({ character: sanitizeCharacterForViewer(char, user.role) });
});

app.post('/api/characters/:id/duplicate', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const source = getCharacterById(req.params.id);
  if (!source) {
    res.status(404).json({ error: 'Personagem não encontrado.' });
    return;
  }
  const now = new Date().toISOString();
  const baseCat = resolveCharacterCategory(source);
  const copyCategory: CharacterCategory = baseCat === 'jogador' ? 'rider_npc' : baseCat;
  const clone: Character = {
    ...JSON.parse(JSON.stringify(source)),
    id: `char-${crypto.randomUUID()}`,
    ownerUserId: null,
    isNpc: true,
    isRiderNpc: copyCategory === 'rider_npc',
    category: copyCategory,
    archived: false,
    name: `${source.name} (Cópia)`.slice(0, 80),
    civilName: `${source.civilName} (Cópia)`.slice(0, 80),
    riderName: source.riderName ? `${source.riderName} (Cópia)`.slice(0, 80) : `${source.civilName} (Cópia)`.slice(0, 80),
    history: [
      {
        id: `h-${crypto.randomUUID()}`,
        timestamp: now,
        summary: `Ficha duplicada a partir de ${source.riderName || source.civilName}.`,
        actor: req.authUser!.displayName,
      },
    ],
    updatedAt: now,
  };
  saveCharacter(clone);
  appendAuditLog(
    req.authUser!.displayName,
    'DUPLICAR_PERSONAGEM',
    `Duplicado: ${source.riderName || source.civilName} -> ${clone.id}`,
  );
  broadcastCharacterUpdated(clone);
  broadcastObsState();
  res.status(201).json({ character: sanitizeCharacterForViewer(clone, req.authUser!.role) });
});

app.delete('/api/characters/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const char = getCharacterById(req.params.id);
  if (!char) {
    res.status(404).json({ error: 'Personagem não encontrado.' });
    return;
  }
  db.prepare('DELETE FROM characters WHERE id = ?').run(req.params.id);
  appendAuditLog(req.authUser!.displayName, 'REMOVER_PERSONAGEM', `Removido: ${char.riderName}`);
  broadcastEvent('character:delete', { id: req.params.id }, { includeObs: true });
  broadcastObsState();
  res.json({ ok: true });
});

// ================= DICE ROLLER (SERVER CRYPTOGRAPHIC) =================

app.post('/api/dice/roll', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const { dieType = 12, count = 1, modifier = 0, label = 'Teste DGP', attributeUsed, shareChannelId } =
    req.body ?? {};
  const allowedDice = [4, 6, 8, 10, 12, 20, 100];
  const die = allowedDice.includes(Number(dieType)) ? Number(dieType) : 12;
  const diceCount = Math.max(1, Math.min(10, Math.trunc(Number(count) || 1)));
  const mod = Math.max(-20, Math.min(50, Math.trunc(Number(modifier) || 0)));

  const results: number[] = [];
  for (let i = 0; i < diceCount; i++) {
    results.push(crypto.randomInt(1, die + 1));
  }
  const sum = results.reduce((acc, v) => acc + v, 0);
  const total = sum + mod;

  const chars = listCharacters();
  const myChar = chars.find((c) => c.ownerUserId === user.id);
  const rollerName = myChar ? `${myChar.riderName} (${myChar.civilName})` : user.displayName;
  const streamer = getState<StreamerOverlaySettings>('streamer', {
    scene: 'Cena de Jogo',
    showMainHud: true,
    showPlayersHud: true,
    showCombat: true,
    showTurnOrder: true,
    showDice: true,
    showScoreboard: true,
    showAnnouncements: true,
    showMissionInfo: true,
    autoShowDiceOnRoll: true,
    featuredCharacterId: null,
    activeEvent: null,
  });

  const record: DiceRollRecord = {
    id: `roll-${crypto.randomUUID()}`,
    userId: user.id,
    rollerName,
    dieType: die,
    count: diceCount,
    modifier: mod,
    results,
    total,
    label: String(label || 'Rolagem').slice(0, 80),
    attributeUsed: typeof attributeUsed === 'string' ? attributeUsed.slice(0, 30) : undefined,
    isCriticalHit: die === 12 && diceCount === 1 && results[0] === 12,
    isCriticalMiss: die === 12 && diceCount === 1 && results[0] === 1,
    approvedForObs: Boolean(streamer.autoShowDiceOnRoll || user.role === 'mestre'),
    createdAt: new Date().toISOString(),
  };

  db.prepare('INSERT INTO dice_rolls (id, user_id, data_json, created_at) VALUES (?, ?, ?, ?)').run(
    record.id,
    user.id,
    JSON.stringify(record),
    record.createdAt,
  );

  broadcastEvent('dice:roll', record, { includeObs: record.approvedForObs });
  if (record.approvedForObs) {
    broadcastObsState();
  }

  let chatMessage: ChatMessage | null = null;
  if (typeof shareChannelId === 'string' && shareChannelId) {
    const chRow = db
      .prepare('SELECT data_json FROM chat_channels WHERE id = ?')
      .get(shareChannelId) as { data_json: string } | undefined;
    if (chRow) {
      const ch = JSON.parse(chRow.data_json) as ChatChannel;
      const canPost =
        ch.type === 'group' ||
        user.role === 'mestre' ||
        ch.participantUserIds.includes(user.id);
      if (canPost) {
        chatMessage = {
          id: `msg-${crypto.randomUUID()}`,
          channelId: ch.id,
          senderUserId: user.id,
          senderName: user.displayName,
          senderCharacterName: myChar?.riderName || user.displayName,
          senderAvatarUrl: myChar?.riderAvatarUrl || user.avatarUrl,
          content: `Rolou ${diceCount}d${die}${mod >= 0 ? `+${mod}` : mod} (${record.label}): ${total}`,
          diceRoll: record,
          createdAt: new Date().toISOString(),
        };
        db.prepare(
          'INSERT INTO chat_messages (id, channel_id, data_json, created_at) VALUES (?, ?, ?, ?)',
        ).run(chatMessage.id, ch.id, JSON.stringify(chatMessage), chatMessage.createdAt);
        broadcastEvent('chat:message', chatMessage, {
          targetUserIds: ch.type === 'private' ? ch.participantUserIds : undefined,
        });
      }
    }
  }

  res.status(201).json({ roll: record, chatMessage });
});

app.patch('/api/dice/:id/obs', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT data_json FROM dice_rolls WHERE id = ?').get(req.params.id) as
    | { data_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Rolagem não encontrada.' });
    return;
  }
  const roll = JSON.parse(row.data_json) as DiceRollRecord;
  roll.approvedForObs = Boolean(req.body?.approvedForObs);
  db.prepare('UPDATE dice_rolls SET data_json = ? WHERE id = ?').run(JSON.stringify(roll), roll.id);
  broadcastEvent('dice:update', roll, { includeObs: true });
  broadcastObsState();
  res.json({ roll });
});

// ================= CHAT & NOTIFICATIONS =================

app.post('/api/chat/channels', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const { name, type, targetUserId } = req.body ?? {};
  if (type === 'private') {
    if (typeof targetUserId !== 'string' || !targetUserId || targetUserId === user.id) {
      res.status(400).json({ error: 'Selecione um destinatário válido.' });
      return;
    }
    const existing = listChannelsForUser(user.id, user.role).find(
      (c) =>
        c.type === 'private' &&
        c.participantUserIds.includes(user.id) &&
        c.participantUserIds.includes(targetUserId),
    );
    if (existing) {
      res.json({ channel: existing });
      return;
    }
    const targetRow = db
      .prepare('SELECT display_name FROM users WHERE id = ?')
      .get(targetUserId) as { display_name: string } | undefined;
    if (!targetRow) {
      res.status(404).json({ error: 'Usuário destinatário não encontrado.' });
      return;
    }
    const ch: ChatChannel = {
      id: `ch-${crypto.randomUUID()}`,
      name: `${user.displayName} & ${targetRow.display_name}`,
      type: 'private',
      participantUserIds: [user.id, targetUserId],
      createdAt: new Date().toISOString(),
    };
    db.prepare('INSERT INTO chat_channels (id, data_json, created_at) VALUES (?, ?, ?)').run(
      ch.id,
      JSON.stringify(ch),
      ch.createdAt,
    );
    broadcastEvent('chat:channel', ch, { targetUserIds: [user.id, targetUserId] });
    res.status(201).json({ channel: ch });
    return;
  }

  // Group channel (any user can create named group or Mestre)
  const cleanName = String(name || 'Grupo DGP').trim().slice(0, 60);
  const ch: ChatChannel = {
    id: `ch-${crypto.randomUUID()}`,
    name: cleanName,
    type: 'group',
    participantUserIds: [],
    createdAt: new Date().toISOString(),
  };
  db.prepare('INSERT INTO chat_channels (id, data_json, created_at) VALUES (?, ?, ?)').run(
    ch.id,
    JSON.stringify(ch),
    ch.createdAt,
  );
  broadcastEvent('chat:channel', ch);
  res.status(201).json({ channel: ch });
});

app.post('/api/chat/messages', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const { channelId, content, imageUrl, asCharacterName, asAvatarUrl } = req.body ?? {};
  const chRow = db.prepare('SELECT data_json FROM chat_channels WHERE id = ?').get(channelId) as
    | { data_json: string }
    | undefined;
  if (!chRow) {
    res.status(404).json({ error: 'Canal não encontrado.' });
    return;
  }
  const channel = JSON.parse(chRow.data_json) as ChatChannel;
  const allowed =
    channel.type === 'group' ||
    user.role === 'mestre' ||
    channel.participantUserIds.includes(user.id);
  if (!allowed) {
    res.status(403).json({ error: 'Sem acesso a este canal.' });
    return;
  }
  if (typeof imageUrl === 'string' && imageUrl && !isValidImageSrc(imageUrl)) {
    res.status(400).json({ error: 'Imagem inválida.' });
    return;
  }
  const cleanText = String(content || '').trim();
  if (!cleanText && !imageUrl) {
    res.status(400).json({ error: 'Mensagem vazia.' });
    return;
  }

  const myChar = listCharacters().find((c) => c.ownerUserId === user.id);
  const senderCharName =
    user.role === 'mestre' && typeof asCharacterName === 'string' && asCharacterName.trim()
      ? asCharacterName.trim()
      : myChar?.riderName || user.displayName;
  const senderAvatar =
    user.role === 'mestre' && typeof asAvatarUrl === 'string' && isValidImageSrc(asAvatarUrl)
      ? asAvatarUrl
      : myChar?.riderAvatarUrl || user.avatarUrl;

  const msg: ChatMessage = {
    id: `msg-${crypto.randomUUID()}`,
    channelId: channel.id,
    senderUserId: user.id,
    senderName: user.displayName,
    senderCharacterName: senderCharName,
    senderAvatarUrl: senderAvatar,
    content: cleanText.slice(0, 3000),
    imageUrl: typeof imageUrl === 'string' && imageUrl ? imageUrl : undefined,
    createdAt: new Date().toISOString(),
  };

  db.prepare(
    'INSERT INTO chat_messages (id, channel_id, data_json, created_at) VALUES (?, ?, ?, ?)',
  ).run(msg.id, channel.id, JSON.stringify(msg), msg.createdAt);

  if (channel.type === 'private') {
    const masterIds = (
      db.prepare("SELECT id FROM users WHERE role = 'mestre'").all() as Array<{ id: string }>
    ).map((r) => r.id);
    const recipients = Array.from(new Set([...channel.participantUserIds, ...masterIds]));
    broadcastEvent('chat:message', msg, { targetUserIds: recipients });
    for (const uid of channel.participantUserIds) {
      if (uid !== user.id) {
        const notif = createNotification({
          userId: uid,
          category: 'mensagem',
          title: `Mensagem de ${senderCharName}`,
          body: cleanText.slice(0, 120) || 'Enviou uma imagem',
        });
        broadcastEvent('notification:new', notif, { targetUserIds: [uid] });
      }
    }
  } else {
    broadcastEvent('chat:message', msg);
  }

  res.status(201).json({ message: msg });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare('SELECT id, data_json FROM notifications WHERE user_id IS NULL OR user_id = ?')
    .all(user.id) as Array<{ id: string; data_json: string }>;
  const upd = db.prepare('UPDATE notifications SET data_json = ? WHERE id = ?');
  for (const r of rows) {
    const parsed = JSON.parse(r.data_json);
    parsed.isRead = true;
    upd.run(JSON.stringify(parsed), r.id);
  }
  res.json({ ok: true });
});

// ================= PLAYER ACTIONS (MISSIONS, CALENDAR RSVP) =================

app.post('/api/missions/:id/accept', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const row = db.prepare('SELECT data_json FROM missions WHERE id = ?').get(req.params.id) as
    | { data_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Missão não encontrada.' });
    return;
  }
  const mission = JSON.parse(row.data_json) as Mission;
  if (!mission.revealedToPlayers && user.role !== 'mestre') {
    res.status(403).json({ error: 'Missão ainda não revelada.' });
    return;
  }
  const myChar = listCharacters().find((c) => c.ownerUserId === user.id);
  if (!myChar) {
    res.status(400).json({ error: 'Crie seu personagem antes de aceitar missões.' });
    return;
  }
  if (!mission.acceptedByCharacterIds.includes(myChar.id)) {
    mission.acceptedByCharacterIds.push(myChar.id);
  }
  if (mission.status === 'disponivel') {
    mission.status = 'em_andamento';
  }
  db.prepare('UPDATE missions SET data_json = ? WHERE id = ?').run(
    JSON.stringify(mission),
    mission.id,
  );
  broadcastEvent('mission:update', mission, { includeObs: mission.revealedToPlayers });
  broadcastObsState();
  res.json({ mission });
});

app.post('/api/calendar/:id/rsvp', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const status = req.body?.status;
  if (!['confirmado', 'talvez', 'ausente'].includes(status)) {
    res.status(400).json({ error: 'Status de confirmação inválido.' });
    return;
  }
  const row = db.prepare('SELECT data_json FROM calendar_events WHERE id = ?').get(req.params.id) as
    | { data_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Evento não encontrado.' });
    return;
  }
  const evt = JSON.parse(row.data_json) as CalendarEvent;
  evt.rsvps[user.id] = status;
  db.prepare('UPDATE calendar_events SET data_json = ? WHERE id = ?').run(
    JSON.stringify(evt),
    evt.id,
  );
  broadcastEvent('calendar:update', evt);
  res.json({ event: evt });
});

// ================= MASTER ADMIN PANEL ROUTES =================

app.post('/api/master/users', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const { username, email, displayName, password, role } = req.body ?? {};
  const allowedRoles: UserRole[] = ['jogador', 'admin', 'mestre'];
  if (
    typeof username !== 'string' ||
    username.trim().length < 3 ||
    typeof email !== 'string' ||
    !email.includes('@') ||
    typeof password !== 'string' ||
    password.length < 6 ||
    !allowedRoles.includes(role)
  ) {
    res.status(400).json({ error: 'Dados inválidos para criação de usuário.' });
    return;
  }
  const id = `user-${crypto.randomUUID()}`;
  const recoveryCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const now = new Date().toISOString();
  try {
    db.prepare(
      `INSERT INTO users (id, username, email, display_name, avatar_url, role, approved, status, password_hash, recovery_code_hash, preferences_json, created_at)
       VALUES (?, ?, ?, ?, '', ?, 1, 'offline', ?, ?, '{}', ?)`,
    ).run(
      id,
      username.trim().toLowerCase(),
      email.trim().toLowerCase(),
      (typeof displayName === 'string' && displayName.trim()) || username.trim(),
      role,
      hashPassword(password),
      hashPassword(recoveryCode),
      now,
    );
  } catch {
    res.status(409).json({ error: 'Usuário ou e-mail já existe.' });
    return;
  }
  appendAuditLog(
    req.authUser!.displayName,
    'CRIAR_USUARIO',
    `Criou ${username} com função ${role}.`,
  );
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ user: toPublicUser(mapDbUser(row)), recoveryCode });
});

app.patch('/api/master/users/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const { role, approved } = req.body ?? {};
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Usuário não encontrado.' });
    return;
  }
  const target = mapDbUser(row);
  const nextRole: UserRole = ['mestre', 'admin', 'jogador'].includes(role) ? role : target.role;
  const nextApproved = typeof approved === 'boolean' ? (approved ? 1 : 0) : target.approved;
  db.prepare('UPDATE users SET role = ?, approved = ? WHERE id = ?').run(
    nextRole,
    nextApproved,
    target.id,
  );
  appendAuditLog(
    req.authUser!.displayName,
    'ATUALIZAR_USUARIO',
    `Usuário ${target.username}: função=${nextRole}, aprovado=${Boolean(nextApproved)}`,
  );
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(target.id) as Record<
    string,
    unknown
  >;
  res.json({ user: toPublicUser(mapDbUser(updated)) });
});

app.post(
  '/api/master/users/:id/reset-code',
  requireAuth,
  requireMaster,
  (req: AuthedRequest, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const target = mapDbUser(row);
    const tempCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    db.prepare(
      "INSERT INTO password_reset_requests (id, user_id, username, status, temp_code_hash, created_at) VALUES (?, ?, ?, 'emitido', ?, ?)",
    ).run(
      `rst-${crypto.randomUUID()}`,
      target.id,
      target.username,
      hashPassword(tempCode),
      new Date().toISOString(),
    );
    res.json({ tempCode, username: target.username });
  },
);

app.delete('/api/master/users/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  if (req.params.id === req.authUser!.id) {
    res.status(400).json({ error: 'Você não pode excluir sua própria conta de Mestre.' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  appendAuditLog(req.authUser!.displayName, 'EXCLUIR_USUARIO', `Removeu usuário ${req.params.id}`);
  res.json({ ok: true });
});

// Buckles CRUD
function upsertMasterBuckle(req: AuthedRequest, res: express.Response, forcedId?: string) {
  const b = req.body ?? {};
  const imageUrl = typeof b.imageUrl === 'string' ? b.imageUrl.trim() : '';
  if (!isValidImageSrc(imageUrl)) {
    res.status(400).json({ error: 'Imagem inválida.' });
    return;
  }
  const id = forcedId || (typeof b.id === 'string' && b.id ? b.id : `buckle-${crypto.randomUUID()}`);
  const existingRow = db.prepare('SELECT data_json FROM buckles WHERE id = ?').get(id) as
    | { data_json: string }
    | undefined;
  const prevBuckle = existingRow ? (JSON.parse(existingRow.data_json) as BuckleItem) : null;

  const item: BuckleItem = {
    id,
    name: String(b.name || prevBuckle?.name || 'Novo Raise Buckle').slice(0, 80),
    category: b.category || prevBuckle?.category || 'Large Buckle',
    imageUrl,
    description: String(b.description ?? prevBuckle?.description ?? '').slice(0, 1500),
    effects: String(b.effects ?? prevBuckle?.effects ?? '').slice(0, 1500),
    attributeBonuses: normalizeFormBonuses(
      b.attributeBonuses ||
        prevBuckle?.attributeBonuses || { mental: 0, fisico: 0, agilidade: 0, foco: 0 },
    ),
    unlockedAbilities: Array.isArray(b.unlockedAbilities)
      ? b.unlockedAbilities
      : prevBuckle?.unlockedAbilities || [],
    peCost: Math.max(0, Math.trunc(Number(b.peCost ?? prevBuckle?.peCost ?? 0) || 0)),
    restrictions: String(
      b.restrictions ?? prevBuckle?.restrictions ?? 'Compatível com Desire Driver',
    ).slice(0, 300),
    compatibleDrivers: Array.isArray(b.compatibleDrivers)
      ? b.compatibleDrivers
      : prevBuckle?.compatibleDrivers || ['Desire Driver'],
    createdBy: prevBuckle?.createdBy || req.authUser!.displayName,
  };

  db.prepare(
    `INSERT INTO buckles (id, data_json, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json`,
  ).run(item.id, JSON.stringify(item), new Date().toISOString());

  // Propagate updated imageUrl/name/description/effects to matching player inventory entries linked by buckleId
  const allInv = listInventory();
  const invUpd = db.prepare('UPDATE inventory SET data_json = ?, updated_at = ? WHERE id = ?');
  const now = new Date().toISOString();
  for (const inv of allInv) {
    if (inv.buckleId === item.id) {
      const updatedInv: InventoryEntry = {
        ...inv,
        name: item.name,
        imageUrl: item.imageUrl,
        description: item.description,
        effect: item.effects,
      };
      invUpd.run(JSON.stringify(updatedInv), now, updatedInv.id);
      broadcastEvent('inventory:update', updatedInv);
    }
  }

  appendAuditLog(
    req.authUser!.displayName,
    prevBuckle ? 'EDITAR_BUCKLE' : 'SALVAR_BUCKLE',
    `Buckle ${prevBuckle ? 'atualizado' : 'salvo'}: ${item.name}`,
  );
  broadcastEvent('buckle:update', item);
  broadcastObsState();
  res.status(prevBuckle ? 200 : 201).json({ buckle: item });
}

app.post('/api/master/buckles', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  upsertMasterBuckle(req, res);
});

app.patch('/api/master/buckles/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  upsertMasterBuckle(req, res, req.params.id);
});

app.delete('/api/master/buckles/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM buckles WHERE id = ?').run(req.params.id);
  broadcastEvent('buckle:delete', { id: req.params.id });
  broadcastObsState();
  res.json({ ok: true });
});

// Inventory CRUD (Mestre only)
app.post('/api/master/inventory', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const entry = req.body ?? {};
  if (!entry.characterId || !entry.name) {
    res.status(400).json({ error: 'Informe o personagem e o nome do item.' });
    return;
  }
  const refBuckle = entry.buckleId
    ? listBuckles().find((b) => b.id === String(entry.buckleId))
    : undefined;
  const resolvedImageUrl =
    typeof entry.imageUrl === 'string' && entry.imageUrl.trim()
      ? entry.imageUrl.trim()
      : refBuckle?.imageUrl || '';

  if (!isValidImageSrc(resolvedImageUrl)) {
    res.status(400).json({ error: 'Imagem inválida.' });
    return;
  }
  const item: InventoryEntry = {
    id: entry.id || `inv-${crypto.randomUUID()}`,
    characterId: String(entry.characterId),
    name: String(entry.name).slice(0, 80),
    category: entry.category || 'Equipamentos',
    quantity: Math.max(1, Math.trunc(Number(entry.quantity) || 1)),
    imageUrl: resolvedImageUrl,
    description: String(entry.description || refBuckle?.description || '').slice(0, 1000),
    effect: String(entry.effect || refBuckle?.effects || '').slice(0, 1000),
    buckleId: entry.buckleId ? String(entry.buckleId) : undefined,
  };
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO inventory (id, character_id, data_json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
  ).run(item.id, item.characterId, JSON.stringify(item), now);

  const char = getCharacterById(item.characterId);
  if (char?.ownerUserId) {
    const notif = createNotification({
      userId: char.ownerUserId,
      category: 'inventario',
      title: 'Novo item no Inventário',
      body: `${item.name} (x${item.quantity}) foi entregue ao seu Rider pelo Mestre.`,
    });
    broadcastEvent('notification:new', notif, { targetUserIds: [char.ownerUserId] });
  }
  appendAuditLog(
    req.authUser!.displayName,
    'ENTREGAR_ITEM',
    `${item.name} -> ${char?.riderName || item.characterId}`,
  );
  broadcastEvent('inventory:update', item);
  broadcastObsState();
  res.status(201).json({ item });
});

app.delete('/api/master/inventory/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM inventory WHERE id = ?').run(req.params.id);
  broadcastEvent('inventory:delete', { id: req.params.id });
  broadcastObsState();
  res.json({ ok: true });
});

// Missions CRUD
app.post('/api/master/missions', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const m = req.body ?? {};
  const mission: Mission = {
    id: m.id || `mission-${crypto.randomUUID()}`,
    title: String(m.title || 'Nova Missão DGP').slice(0, 120),
    type: String(m.type || 'Caçada aos Jyamatos').slice(0, 60),
    description: String(m.description || '').slice(0, 3000),
    objectives: Array.isArray(m.objectives) ? m.objectives.map(String) : [],
    deadline: String(m.deadline || 'A definir'),
    rewards: String(m.rewards || '').slice(0, 500),
    scoreReward: Number(m.scoreReward) || 0,
    status: m.status || 'disponivel',
    assignedCharacterIds: Array.isArray(m.assignedCharacterIds)
      ? m.assignedCharacterIds.map(String)
      : [],
    acceptedByCharacterIds: Array.isArray(m.acceptedByCharacterIds)
      ? m.acceptedByCharacterIds.map(String)
      : [],
    revealedToPlayers: m.revealedToPlayers !== false,
    createdAt: m.createdAt || new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO missions (id, data_json, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json`,
  ).run(mission.id, JSON.stringify(mission), mission.createdAt);

  if (mission.revealedToPlayers) {
    const notif = createNotification({
      userId: null,
      category: 'missao',
      title: `Missão DGP: ${mission.title}`,
      body: mission.description.slice(0, 140),
    });
    broadcastEvent('notification:new', notif);
  }
  appendAuditLog(req.authUser!.displayName, 'SALVAR_MISSAO', `Missão: ${mission.title}`);
  broadcastEvent('mission:update', mission, { includeObs: mission.revealedToPlayers });
  broadcastObsState();
  res.status(201).json({ mission });
});

app.post('/api/master/missions/:id/reward', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT data_json FROM missions WHERE id = ?').get(req.params.id) as
    | { data_json: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Missão não encontrada.' });
    return;
  }
  const mission = JSON.parse(row.data_json) as Mission;
  mission.status = 'concluida';
  db.prepare('UPDATE missions SET data_json = ? WHERE id = ?').run(
    JSON.stringify(mission),
    mission.id,
  );
  const targets =
    Array.isArray(req.body?.characterIds) && req.body.characterIds.length > 0
      ? req.body.characterIds
      : mission.acceptedByCharacterIds;
  for (const cid of targets) {
    const c = getCharacterById(cid);
    if (c) {
      c.score += mission.scoreReward;
      c.history.unshift({
        id: `h-${crypto.randomUUID()}`,
        timestamp: new Date().toISOString(),
        summary: `Missão concluída (${mission.title}): +${mission.scoreReward} pts DGP.`,
        actor: req.authUser!.displayName,
      });
      saveCharacter(c);
      broadcastCharacterUpdated(c);
    }
  }
  broadcastEvent('mission:update', mission, { includeObs: mission.revealedToPlayers });
  broadcastObsState();
  res.json({ mission });
});

app.delete('/api/master/missions/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM missions WHERE id = ?').run(req.params.id);
  broadcastEvent('mission:delete', { id: req.params.id }, { includeObs: true });
  broadcastObsState();
  res.json({ ok: true });
});

// Enemies CRUD
app.post('/api/master/enemies', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const e = req.body ?? {};
  const attrs = normalizeAttributes(e.attributes || { mental: 1, fisico: 2, agilidade: 2, foco: 1 });
  const enemy: EnemyTemplate = {
    id: e.id || `enemy-${crypto.randomUUID()}`,
    name: String(e.name || 'Novo Jyamato').slice(0, 80),
    category: e.category || 'Jyamato',
    pvMax: Math.max(1, Math.trunc(Number(e.pvMax) || 14)),
    peMax: Math.max(0, Math.trunc(Number(e.peMax) || 7)),
    defense: Math.max(1, Math.trunc(Number(e.defense) || 9)),
    attributes: attrs,
    abilities: Array.isArray(e.abilities) ? e.abilities : [],
    notes: String(e.notes || '').slice(0, 1000),
    imageUrl: typeof e.imageUrl === 'string' && isValidImageSrc(e.imageUrl) ? e.imageUrl : '',
  };
  db.prepare(
    `INSERT INTO enemies (id, data_json, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json`,
  ).run(enemy.id, JSON.stringify(enemy), new Date().toISOString());
  broadcastEvent('enemy:update', enemy, { rolesOnly: ['mestre'] });
  res.status(201).json({ enemy });
});

app.delete('/api/master/enemies/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM enemies WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Announcements CRUD
app.post('/api/master/announcements', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const a = req.body ?? {};
  const ann: Announcement = {
    id: a.id || `ann-${crypto.randomUUID()}`,
    title: String(a.title || 'Comunicado DGP').slice(0, 120),
    category: a.category || 'Oficial DGP',
    content: String(a.content || '').slice(0, 3000),
    isPinned: Boolean(a.isPinned),
    authorName: req.authUser!.displayName,
    createdAt: a.createdAt || new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO announcements (id, data_json, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json`,
  ).run(ann.id, JSON.stringify(ann), ann.createdAt);

  const notif = createNotification({
    userId: null,
    category: 'aviso',
    title: ann.title,
    body: ann.content.slice(0, 140),
  });
  broadcastEvent('notification:new', notif);
  broadcastEvent('announcement:update', ann, { includeObs: true });
  broadcastObsState();
  res.status(201).json({ announcement: ann });
});

app.delete(
  '/api/master/announcements/:id',
  requireAuth,
  requireMaster,
  (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
    broadcastEvent('announcement:delete', { id: req.params.id }, { includeObs: true });
    broadcastObsState();
    res.json({ ok: true });
  },
);

// Rules CRUD
app.post('/api/master/rules', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const r = req.body ?? {};
  const chapter: DgpRuleChapter = {
    id: r.id || `rule-${crypto.randomUUID()}`,
    orderIndex: Math.max(1, Math.trunc(Number(r.orderIndex) || 99)),
    title: String(r.title || 'Novo Capítulo').slice(0, 120),
    summary: String(r.summary || '').slice(0, 240),
    content: String(r.content || '').slice(0, 12000),
    updatedAt: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO rules_chapters (id, order_index, data_json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET order_index = excluded.order_index, data_json = excluded.data_json, updated_at = excluded.updated_at`,
  ).run(chapter.id, chapter.orderIndex, JSON.stringify(chapter), chapter.updatedAt);
  broadcastEvent('rules:update', listRules());
  res.status(201).json({ chapter });
});

app.delete('/api/master/rules/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM rules_chapters WHERE id = ?').run(req.params.id);
  broadcastEvent('rules:update', listRules());
  res.json({ ok: true });
});

// Calendar CRUD
app.post('/api/master/calendar', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const c = req.body ?? {};
  const evt: CalendarEvent = {
    id: c.id || `cal-${crypto.randomUUID()}`,
    title: String(c.title || 'Sessão DGP').slice(0, 120),
    eventType: c.eventType || 'Sessão',
    dateIso: String(c.dateIso || new Date().toISOString()),
    description: String(c.description || '').slice(0, 1500),
    rsvps: c.rsvps || {},
  };
  db.prepare(
    `INSERT INTO calendar_events (id, data_json, date_iso) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, date_iso = excluded.date_iso`,
  ).run(evt.id, JSON.stringify(evt), evt.dateIso);
  broadcastEvent('calendar:update', evt);
  res.status(201).json({ event: evt });
});

app.delete('/api/master/calendar/:id', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM calendar_events WHERE id = ?').run(req.params.id);
  broadcastEvent('calendar:delete', { id: req.params.id });
  res.json({ ok: true });
});

// Campaign Config
app.patch('/api/master/config', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const current = getState<CampaignConfig>('config', DEFAULT_CAMPAIGN_CONFIG);
  const body = req.body ?? {};
  const updated: CampaignConfig = {
    ...current,
    campaignName:
      typeof body.campaignName === 'string' && body.campaignName.trim()
        ? body.campaignName.trim().slice(0, 80)
        : current.campaignName,
    seasonTitle:
      typeof body.seasonTitle === 'string' && body.seasonTitle.trim()
        ? body.seasonTitle.trim().slice(0, 100)
        : current.seasonTitle,
    critHitBonusDamage: Number.isFinite(Number(body.critHitBonusDamage))
      ? Math.max(0, Math.min(20, Math.trunc(Number(body.critHitBonusDamage))))
      : current.critHitBonusDamage,
    critMissMode: ['zero_damage', 'half_damage', 'master_choice'].includes(body.critMissMode)
      ? body.critMissMode
      : current.critMissMode,
    critMissReduction: Number.isFinite(Number(body.critMissReduction))
      ? Math.max(0, Math.min(20, Math.trunc(Number(body.critMissReduction))))
      : current.critMissReduction,
    peRecoveryPerTurn: Number.isFinite(Number(body.peRecoveryPerTurn))
      ? Math.max(0, Math.min(5, Math.trunc(Number(body.peRecoveryPerTurn))))
      : current.peRecoveryPerTurn,
    allowPlayerAvatarEdit:
      typeof body.allowPlayerAvatarEdit === 'boolean'
        ? body.allowPlayerAvatarEdit
        : current.allowPlayerAvatarEdit,
  };
  setState('config', updated);
  if (typeof body.requireApproval === 'boolean') {
    setState('require_approval', { enabled: body.requireApproval });
  }
  broadcastEvent('config:update', updated);
  broadcastObsState();
  res.json({
    config: updated,
    requireApproval: getState<{ enabled: boolean }>('require_approval', { enabled: false }).enabled,
  });
});

// Special Invite / Replay DGP Envelope (Mestre only)
app.post('/api/master/invite-replay', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const current = getState<SpecialInviteState>('special_invite', {
    version: 1,
    title: 'Convite Oficial — Desire Grand Prix',
    subtitle: 'Você foi selecionado para o Desire Grand Dungeon.',
    message:
      'A partir deste momento, você é um candidato ao título de Dezashin. Leia as diretrizes iniciais, forje seu Kamen Rider e sele o seu desejo mais verdadeiro no Cartão de Desejo.',
    updatedAt: new Date().toISOString(),
  });

  const body = req.body ?? {};
  const nextVersion = current.version + 1;
  const updated: SpecialInviteState = {
    version: nextVersion,
    title:
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : current.title,
    subtitle:
      typeof body.subtitle === 'string' && body.subtitle.trim()
        ? body.subtitle.trim().slice(0, 160)
        : current.subtitle,
    message:
      typeof body.message === 'string' && body.message.trim()
        ? body.message.trim().slice(0, 2000)
        : current.message,
    updatedAt: new Date().toISOString(),
  };

  setState('special_invite', updated);

  const targetUserIds: string[] = Array.isArray(body.targetUserIds)
    ? body.targetUserIds.map(String).filter(Boolean)
    : [];

  if (targetUserIds.length > 0) {
    // Only reset lastInviteVersionSeen for selected users; others stay on nextVersion unless targeted
    const allUsers = db.prepare('SELECT id, preferences_json FROM users').all() as Array<{
      id: string;
      preferences_json: string;
    }>;
    const updStmt = db.prepare('UPDATE users SET preferences_json = ? WHERE id = ?');
    for (const u of allUsers) {
      let prefs: Record<string, unknown> = {};
      try {
        prefs = JSON.parse(u.preferences_json || '{}');
      } catch {
        prefs = {};
      }
      if (targetUserIds.includes(u.id)) {
        prefs.lastInviteVersionSeen = Math.max(0, nextVersion - 1);
      } else {
        prefs.lastInviteVersionSeen = nextVersion;
      }
      updStmt.run(JSON.stringify(prefs), u.id);
    }
    broadcastEvent('invite:replay', updated, { targetUserIds });
  } else {
    broadcastEvent('invite:replay', updated);
  }

  appendAuditLog(
    req.authUser!.displayName,
    'REAPRESENTAR_CONVITE',
    targetUserIds.length > 0
      ? `Convite especial enviado para ${targetUserIds.length} participante(s).`
      : `Convite especial reapresentado para todos (${updated.title}).`,
  );
  res.json({ specialInvite: updated });
});

// ================= REAL-TIME COMBAT =================

function buildCombatParticipantFromChar(c: Character): CombatParticipant {
  const stats = getCharacterStats(c);
  return {
    id: `cp-${c.id}`,
    sourceType: c.isNpc ? 'npc' : 'character',
    sourceId: c.id,
    name: c.civilName || c.name,
    riderName: c.riderName || c.civilName || c.name,
    color: c.riderColor,
    avatarUrl: c.isTransformed ? c.riderAvatarUrl || c.civilAvatarUrl : c.civilAvatarUrl,
    attributes: stats.effectiveAttributes,
    pvCurrent: Math.min(c.pvCurrent, stats.pvMax),
    pvMax: stats.pvMax,
    peCurrent: Math.min(c.peCurrent, stats.peMax),
    peMax: stats.peMax,
    defense: stats.defense,
    tempEffects: [],
    isEliminated: c.status === 'eliminado' || c.pvCurrent <= 0,
  };
}

function buildCombatParticipantFromEnemy(e: EnemyTemplate, instanceIndex: number): CombatParticipant {
  return {
    id: `cp-${e.id}-${crypto.randomUUID().slice(0, 6)}`,
    sourceType: 'enemy',
    sourceId: e.id,
    name: instanceIndex > 1 ? `${e.name} #${instanceIndex}` : e.name,
    riderName: e.category,
    color: '#DC2626',
    avatarUrl: e.imageUrl,
    attributes: e.attributes,
    pvCurrent: e.pvMax,
    pvMax: e.pvMax,
    peCurrent: e.peMax,
    peMax: e.peMax,
    defense: e.defense,
    tempEffects: [],
    isEliminated: false,
  };
}

app.post('/api/master/combat/start', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const { title = 'Arena Desire Grand Prix', characterIds = [], enemyIds = [] } = req.body ?? {};
  const allChars = listCharacters();
  const allEnemies = listEnemies();

  const rawParticipants: CombatParticipant[] = [];
  for (const cid of Array.isArray(characterIds) ? characterIds : []) {
    const ch = allChars.find((c) => c.id === cid);
    if (ch) rawParticipants.push(buildCombatParticipantFromChar(ch));
  }
  const enemyCounts: Record<string, number> = {};
  for (const eid of Array.isArray(enemyIds) ? enemyIds : []) {
    const en = allEnemies.find((e) => e.id === eid);
    if (en) {
      enemyCounts[eid] = (enemyCounts[eid] || 0) + 1;
      rawParticipants.push(buildCombatParticipantFromEnemy(en, enemyCounts[eid]));
    }
  }

  const ordered = sortCombatParticipants(rawParticipants);
  const now = new Date().toISOString();
  const session: CombatSession = {
    id: `combat-${crypto.randomUUID()}`,
    title: String(title || 'Arena DGP').slice(0, 100),
    isActive: true,
    round: 1,
    currentTurnIndex: 0,
    participants: ordered,
    logs: [
      {
        id: `clog-${crypto.randomUUID()}`,
        timestamp: now,
        round: 1,
        actorName: 'Sistema DGP',
        message: `Combate iniciado: ${ordered.length} combatentes ordenados por Agilidade.`,
        kind: 'system',
      },
    ],
    startedAt: now,
  };

  setState('combat', session);
  appendAuditLog(req.authUser!.displayName, 'INICIAR_COMBATE', session.title);
  broadcastEvent('combat:update', session, { includeObs: true });
  broadcastObsState();
  res.json({ combat: session });
});

app.post('/api/master/combat/next-turn', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const combat = getState<CombatSession>('combat', {
    id: 'combat-default',
    title: 'Arena DGP',
    isActive: false,
    round: 1,
    currentTurnIndex: 0,
    participants: [],
    logs: [],
    startedAt: new Date().toISOString(),
  });
  if (!combat.isActive || combat.participants.length === 0) {
    res.status(400).json({ error: 'Nenhum combate ativo no momento.' });
    return;
  }
  const config = getState<CampaignConfig>('config', DEFAULT_CAMPAIGN_CONFIG);
  let nextIdx = combat.currentTurnIndex + 1;
  let nextRound = combat.round;
  if (nextIdx >= combat.participants.length) {
    nextIdx = 0;
    nextRound += 1;
  }
  // Skip eliminated participants if at least one active exists
  const hasActive = combat.participants.some((p) => !p.isEliminated && p.pvCurrent > 0);
  if (hasActive) {
    let guard = 0;
    while (
      (combat.participants[nextIdx].isEliminated || combat.participants[nextIdx].pvCurrent <= 0) &&
      guard < combat.participants.length
    ) {
      nextIdx += 1;
      if (nextIdx >= combat.participants.length) {
        nextIdx = 0;
        nextRound += 1;
      }
      guard += 1;
    }
  }

  combat.currentTurnIndex = nextIdx;
  combat.round = nextRound;
  const activeParticipant = applyTurnPeRecovery(
    combat.participants[nextIdx],
    config.peRecoveryPerTurn,
  );
  combat.participants[nextIdx] = activeParticipant;

  // Sync PE recovery back to character sheet if character/npc
  if (activeParticipant.sourceType !== 'enemy') {
    const ch = getCharacterById(activeParticipant.sourceId);
    if (ch) {
      ch.peCurrent = activeParticipant.peCurrent;
      saveCharacter(ch);
      broadcastCharacterUpdated(ch);
    }
  }

  combat.logs.unshift({
    id: `clog-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    round: combat.round,
    actorName: activeParticipant.riderName || activeParticipant.name,
    message: `Iniciou o turno (Rodada ${combat.round}) e recuperou +${config.peRecoveryPerTurn} PE.`,
    kind: 'turn',
  });
  combat.logs = combat.logs.slice(0, 80);

  setState('combat', combat);
  broadcastEvent('combat:update', combat, { includeObs: true });
  broadcastObsState();
  res.json({ combat });
});

app.post('/api/master/combat/action', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const combat = getState<CombatSession>('combat', {
    id: 'combat-default',
    title: 'Arena DGP',
    isActive: false,
    round: 1,
    currentTurnIndex: 0,
    participants: [],
    logs: [],
    startedAt: new Date().toISOString(),
  });
  const { participantId, pvDelta = 0, peDelta = 0, addEffect, removeEffect, note } = req.body ?? {};
  const idx = combat.participants.findIndex((p) => p.id === participantId);
  if (idx === -1) {
    res.status(404).json({ error: 'Combatente não encontrado.' });
    return;
  }
  const p = { ...combat.participants[idx] };
  const pvD = Math.trunc(Number(pvDelta) || 0);
  const peD = Math.trunc(Number(peDelta) || 0);

  p.pvCurrent = Math.max(0, Math.min(p.pvMax, p.pvCurrent + pvD));
  p.peCurrent = Math.max(0, Math.min(p.peMax, p.peCurrent + peD));
  if (p.pvCurrent <= 0) {
    p.isEliminated = true;
  } else if (pvD > 0) {
    p.isEliminated = false;
  }
  if (typeof addEffect === 'string' && addEffect.trim()) {
    p.tempEffects = [...p.tempEffects, addEffect.trim().slice(0, 40)];
  }
  if (typeof removeEffect === 'string') {
    p.tempEffects = p.tempEffects.filter((e) => e !== removeEffect);
  }
  combat.participants[idx] = p;

  if (p.sourceType !== 'enemy') {
    const ch = getCharacterById(p.sourceId);
    if (ch) {
      ch.pvCurrent = p.pvCurrent;
      ch.peCurrent = p.peCurrent;
      saveCharacter(ch);
      broadcastCharacterUpdated(ch);
    }
  }

  const msgParts: string[] = [];
  if (pvD < 0) msgParts.push(`sofreu ${Math.abs(pvD)} de dano (PV ${p.pvCurrent}/${p.pvMax})`);
  if (pvD > 0) msgParts.push(`recuperou ${pvD} PV (PV ${p.pvCurrent}/${p.pvMax})`);
  if (peD < 0) msgParts.push(`gastou ${Math.abs(peD)} PE (PE ${p.peCurrent}/${p.peMax})`);
  if (peD > 0) msgParts.push(`recuperou ${peD} PE (PE ${p.peCurrent}/${p.peMax})`);
  if (addEffect) msgParts.push(`recebeu efeito "${addEffect}"`);
  if (note) msgParts.push(String(note));

  combat.logs.unshift({
    id: `clog-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    round: combat.round,
    actorName: p.riderName || p.name,
    message: msgParts.join(' · ') || 'Atualização de estado em combate.',
    kind: pvD < 0 ? 'damage' : pvD > 0 ? 'heal' : 'effect',
  });
  combat.logs = combat.logs.slice(0, 80);

  setState('combat', combat);
  broadcastEvent('combat:update', combat, { includeObs: true });
  broadcastObsState();
  res.json({ combat });
});

app.post('/api/master/combat/end', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const combat = getState<CombatSession>('combat', {
    id: 'combat-default',
    title: 'Arena DGP',
    isActive: false,
    round: 1,
    currentTurnIndex: 0,
    participants: [],
    logs: [],
    startedAt: new Date().toISOString(),
  });
  combat.isActive = false;
  combat.logs.unshift({
    id: `clog-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    round: combat.round,
    actorName: 'Sistema DGP',
    message: 'Combate encerrado pelo Mestre.',
    kind: 'system',
  });
  setState('combat', combat);
  broadcastEvent('combat:update', combat, { includeObs: true });
  broadcastObsState();
  res.json({ combat });
});

// ================= STREAMER MODE & OBS OVERLAYS =================

app.patch('/api/master/streamer', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const current = normalizeStreamerSettings(
    getState<Partial<StreamerOverlaySettings>>('streamer', DEFAULT_STREAMER_SETTINGS),
  );
  const body = req.body ?? {};
  const updated = normalizeStreamerSettings({
    ...current,
    ...(body.scene ? { scene: body.scene } : {}),
    ...(typeof body.showMainHud === 'boolean' ? { showMainHud: body.showMainHud } : {}),
    ...(typeof body.showPlayersHud === 'boolean' ? { showPlayersHud: body.showPlayersHud } : {}),
    ...(typeof body.showPvOverlay === 'boolean' ? { showPvOverlay: body.showPvOverlay } : {}),
    ...(typeof body.showEquipmentOverlay === 'boolean'
      ? { showEquipmentOverlay: body.showEquipmentOverlay }
      : {}),
    ...(typeof body.showCombat === 'boolean' ? { showCombat: body.showCombat } : {}),
    ...(typeof body.showTurnOrder === 'boolean' ? { showTurnOrder: body.showTurnOrder } : {}),
    ...(typeof body.showDice === 'boolean' ? { showDice: body.showDice } : {}),
    ...(typeof body.showScoreboard === 'boolean' ? { showScoreboard: body.showScoreboard } : {}),
    ...(typeof body.showAnnouncements === 'boolean'
      ? { showAnnouncements: body.showAnnouncements }
      : {}),
    ...(typeof body.showMissionInfo === 'boolean'
      ? { showMissionInfo: body.showMissionInfo }
      : {}),
    ...(typeof body.autoShowDiceOnRoll === 'boolean'
      ? { autoShowDiceOnRoll: body.autoShowDiceOnRoll }
      : {}),
    ...(body.featuredCharacterId !== undefined
      ? { featuredCharacterId: body.featuredCharacterId }
      : {}),
    ...(Array.isArray(body.selectedCharacterIds)
      ? { selectedCharacterIds: body.selectedCharacterIds.map(String) }
      : {}),
    ...(typeof body.pvBarOrientation === 'string'
      ? { pvBarOrientation: body.pvBarOrientation }
      : {}),
    ...(typeof body.overlayScale === 'string' ? { overlayScale: body.overlayScale } : {}),
    ...(typeof body.overlayPosition === 'string' ? { overlayPosition: body.overlayPosition } : {}),
    ...(typeof body.overlayLayout === 'string' ? { overlayLayout: body.overlayLayout } : {}),
    ...(body.activeEvent !== undefined ? { activeEvent: body.activeEvent } : {}),
  });
  setState('streamer', updated);
  broadcastEvent('streamer:update', updated, { includeObs: true });
  broadcastObsState();
  res.json({ streamer: updated });
});

app.post('/api/master/obs-tokens', requireAuth, requireMaster, (req: AuthedRequest, res) => {
  const { action, id, label } = req.body ?? {};
  let invalidatedTokenValue: string | null = null;
  if ((action === 'revoke' || action === 'regenerate') && id) {
    const existing = db
      .prepare('SELECT token_value FROM obs_tokens WHERE id = ?')
      .get(id) as { token_value: string } | undefined;
    if (existing) {
      invalidatedTokenValue = existing.token_value;
    }
  }

  if (action === 'revoke' && id) {
    db.prepare('UPDATE obs_tokens SET is_active = 0 WHERE id = ?').run(id);
  } else if (action === 'regenerate' && id) {
    const token = crypto.randomBytes(20).toString('hex');
    db.prepare('UPDATE obs_tokens SET token_value = ?, is_active = 1 WHERE id = ?').run(token, id);
  } else {
    const token = crypto.randomBytes(20).toString('hex');
    db.prepare(
      'INSERT INTO obs_tokens (id, label, token_value, is_active, created_at) VALUES (?, ?, ?, 1, ?)',
    ).run(
      `obs-${crypto.randomUUID()}`,
      String(label || 'Nova Cena OBS').slice(0, 60),
      token,
      new Date().toISOString(),
    );
  }

  if (invalidatedTokenValue) {
    for (const client of clients) {
      if (client.kind === 'obs' && client.obsToken === invalidatedTokenValue) {
        try {
          client.ws.close(1008, 'Token OBS revogado');
        } catch {
          // Ignore close error
        }
        clients.delete(client);
      }
    }
  }

  const tokens = db
    .prepare('SELECT id, label, token_value, is_active, created_at FROM obs_tokens ORDER BY created_at DESC')
    .all();
  res.json({ obsTokens: tokens });
});

// Read-only token-authenticated OBS endpoint (NEVER exposes Wishes or secret Master info)
app.get('/api/obs/state', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : undefined;
  if (!validateObsToken(token)) {
    res.status(401).json({ error: 'Token OBS inválido ou revogado.' });
    return;
  }
  res.json(buildObsSnapshot());
});

// ================= VITE DEV / PRODUCTION SERVING =================

async function startServer() {
  const parsedPort = Number(process.env.PORT);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
  const isCompiledBundle = Boolean(process.argv[1]?.endsWith('server.mjs'));
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.DGD_RUNTIME === 'production' ||
    Boolean(process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_SERVICE_ID) ||
    isCompiledBundle;

  console.log(
    `[DGD Boot 1/6] Processo Node iniciado (node=${process.version}, mode=${isProd ? 'production' : 'development'}, pid=${process.pid}, port=${port})`,
  );
  console.log(
    `[DGD Boot 2/6] Diretório de dados resolvido (DATA_DIR=${DATA_DIR}, DB_PATH=${DB_PATH})`,
  );

  if (isProd && !getConfiguredMasterPasscode()) {
    console.warn(
      '[DGD WARNING] DGD_MASTER_PASSCODE não definida. O primeiro acesso poderá reivindicar a conta de Mestre sem código do servidor.',
    );
  }

  console.log('[DGD Boot 3/6] Inicializando SQLite (better-sqlite3)...');
  initDatabase();
  console.log('[DGD Boot 4/6] Schema e seed SQLite verificados com sucesso.');

  console.log(
    `[DGD Boot 5/6] Configurando Express, WebSocket e frontend (${isProd ? 'dist estático' : 'Vite dev'})...`,
  );
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexHtml)) {
      throw new Error(
        `Build de produção não encontrado em ${indexHtml}. Execute "npm run build" antes de iniciar o servidor.`,
      );
    }
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'Rota da API não encontrada.' });
    });
    app.use(
      express.static(distDir, {
        index: 'index.html',
        maxAge: '1h',
      }),
    );
    app.get('*', (_req, res) => {
      res.sendFile(indexHtml);
    });
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', (err) => {
      reject(err);
    });
    server.listen(port, '0.0.0.0', () => {
      console.log(
        `[DGD Boot 6/6] Desire Grand Dungeon (${isProd ? 'production' : 'development'}) listening on http://0.0.0.0:${port} | SQLite: ${DB_PATH} (dir: ${DATA_DIR})`,
      );
      resolve();
    });
  });

  server.on('error', (err) => {
    console.error('[DGD HTTP ERROR]', err?.message || err);
  });
}

let shuttingDown = false;
function gracefulShutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[DGD] Recebido ${signal}. Encerrando servidor e sincronizando SQLite...`);
  clearInterval(wsHeartbeat);
  for (const client of clients) {
    try {
      client.ws.close(1001, 'Server shutting down');
    } catch {
      // Ignore WS close errors
    }
  }
  clients.clear();
  try {
    wss.close();
  } catch {
    // Ignore
  }
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
  setTimeout(() => {
    closeDatabase();
    process.exit(0);
  }, 5000).unref();
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

startServer().catch((err) => {
  console.error('[DGD FATAL] Falha na inicialização do servidor:', err?.stack || err?.message || err);
  closeDatabase();
  process.exit(1);
});
