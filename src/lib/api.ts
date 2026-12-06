import type { PublicUser } from '../server/auth';
import type {
  Announcement,
  BuckleItem,
  CalendarEvent,
  CampaignConfig,
  Character,
  ChatChannel,
  ChatMessage,
  CombatSession,
  DgpRuleChapter,
  DiceRollRecord,
  EnemyTemplate,
  InventoryEntry,
  Mission,
  NotificationItem,
  SpecialInviteState,
  StreamerOverlaySettings,
} from '../rpg/types';

export interface ObsTokenItem {
  id: string;
  label: string;
  token_value: string;
  is_active: number;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_name: string;
  action: string;
  details: string;
  created_at: string;
}

export interface ResetRequestItem {
  id: string;
  user_id: string;
  username: string;
  status: string;
  created_at: string;
}

export interface AppStatePayload {
  user: PublicUser;
  users: Array<
    Pick<PublicUser, 'id' | 'username' | 'displayName' | 'avatarUrl' | 'role' | 'status'> & {
      email?: string;
      approved?: boolean;
    }
  >;
  characters: Character[];
  buckles: BuckleItem[];
  inventory: InventoryEntry[];
  missions: Mission[];
  enemies: EnemyTemplate[];
  rules: DgpRuleChapter[];
  announcements: Announcement[];
  calendarEvents: CalendarEvent[];
  channels: ChatChannel[];
  messagesByChannel: Record<string, ChatMessage[]>;
  diceRolls: DiceRollRecord[];
  notifications: NotificationItem[];
  combat: CombatSession;
  config: CampaignConfig;
  requireApproval: boolean;
  specialInvite: SpecialInviteState;
  streamer: StreamerOverlaySettings;
  obsTokens: ObsTokenItem[];
  auditLogs: AuditLogItem[];
  resetRequests: ResetRequestItem[];
}

// Memory-only Bearer token (never persisted in localStorage/sessionStorage)
let memoryAuthToken: string | null = null;

export function setMemoryAuthToken(token: string | null) {
  memoryAuthToken = token;
}

export function getMemoryAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'DGD-App',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    const fallbackMessage =
      res.status === 403
        ? 'Acesso negado (HTTP 403). Verifique suas credenciais ou permissões.'
        : `Erro HTTP ${res.status}`;
    const serverMsg = typeof data.error === 'string' && data.error.trim() ? data.error : '';
    throw new ApiError(res.status, serverMsg || fallbackMessage);
  }
  return data as T;
}

export function playDgpSfx(
  kind: 'click' | 'envelope' | 'henshin' | 'dice' | 'notify',
  enabled: boolean,
  volume = 0.5,
) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    const vol = Math.max(0.02, Math.min(0.4, volume * 0.25));

    if (kind === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.06);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (kind === 'envelope') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (kind === 'henshin') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(960, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.35);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.44);
    } else if (kind === 'dice') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(780, now + 0.05);
      osc.frequency.setValueAtTime(1040, now + 0.1);
      gain.gain.setValueAtTime(vol * 0.7, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046, now + 0.09);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.26);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context restrictions
  }
}

export async function fileToBoundedDataUrl(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
    throw new Error('Use imagens PNG, JPG, WEBP ou GIF.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.length > 2_000_000) {
        reject(new Error('Imagem muito grande. Escolha um arquivo abaixo de 1.4 MB.'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadImageFile(file: File): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error('Formato inválido. Envie apenas PNG, JPG, JPEG, WEBP ou GIF.');
  }
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
    throw new Error('Imagem muito grande. Tamanho máximo permitido: 5 MB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
  const res = await apiFetch<{ url: string }>('/api/uploads/image', {
    method: 'POST',
    body: JSON.stringify({ dataUrl, filename: file.name }),
  });
  return res.url;
}
