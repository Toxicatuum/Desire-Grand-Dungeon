import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  apiFetch,
  getMemoryAuthToken,
  playDgpSfx,
  setMemoryAuthToken,
  type AppStatePayload,
} from './lib/api';
import { InvitationFlow } from './components/InvitationFlow';
import { AuthScreen } from './components/AuthScreen';
import { ObsOverlayView } from './components/ObsOverlayView';

const SpiderPhoneShell = lazy(() =>
  import('./components/SpiderPhoneShell').then((module) => ({
    default: module.SpiderPhoneShell,
  })),
);
const MasterPanel = lazy(() =>
  import('./components/MasterPanelPart2').then((module) => ({
    default: module.MasterPanel,
  })),
);

function AppLoading() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-sm text-zinc-400">
      Carregando módulo do DGP...
    </div>
  );
}

export default function App() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  if (pathname.startsWith('/obs/')) {
    const overlayType = pathname.replace(/^\/obs\//, '').split('/')[0] || 'main';
    return <ObsOverlayView overlayType={overlayType} />;
  }

  return <MainCampaignApp />;
}

function MainCampaignApp() {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<{
    hasMaster: boolean;
    requireApproval: boolean;
    masterPasscodeConfigured: boolean;
    pendingApproval?: boolean;
  }>({
    hasMaster: true,
    requireApproval: false,
    masterPasscodeConfigured: false,
    pendingApproval: false,
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [appState, setAppState] = useState<AppStatePayload | null>(null);
  const [viewMode, setViewMode] = useState<'spider_phone' | 'master_panel'>('spider_phone');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const wsRef = useRef<WebSocket | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlightRef = useRef(false);
  const syncQueuedRef = useRef(false);

  const loadFullState = useCallback(async () => {
    // Keep one state request at a time. If events arrive during a request,
    // perform at most one follow-up sync instead of spawning overlapping requests.
    if (syncInFlightRef.current) {
      syncQueuedRef.current = true;
      return;
    }

    syncInFlightRef.current = true;
    try {
      const state = await apiFetch<AppStatePayload>('/api/state');
      setAuthError(null);
      setAppState(state);
    } catch (err) {
      setMemoryAuthToken(null);
      setAppState(null);
      const status = (err as { status?: number }).status;
      if (status === 403) {
        setAuthError((err as Error).message);
      }
    } finally {
      syncInFlightRef.current = false;
      if (syncQueuedRef.current) {
        syncQueuedRef.current = false;
        scheduleStateSync();
      }
    }
  }, []);

  // Coalesce bursts of WebSocket events (for example, a combat action that
  // emits several related updates) into one campaign-state refresh.
  const scheduleStateSync = useCallback(() => {
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      syncTimerRef.current = null;
      void loadFullState();
    }, 300);
  }, [loadFullState]);

  const refreshBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const status = await apiFetch<{
        hasMaster: boolean;
        requireApproval: boolean;
        masterPasscodeConfigured: boolean;
        authenticated?: boolean;
        pendingApproval?: boolean;
        token?: string | null;
      }>('/api/auth/status');
      setAuthStatus({
        hasMaster: status.hasMaster,
        requireApproval: status.requireApproval,
        masterPasscodeConfigured: status.masterPasscodeConfigured,
        pendingApproval: Boolean(status.pendingApproval),
      });
      if (status.pendingApproval) {
        setMemoryAuthToken(null);
        setAppState(null);
        setAuthError('Sua conta ainda aguarda aprovação do Mestre do DGP.');
      } else if (status.authenticated) {
        if (status.token) setMemoryAuthToken(status.token);
        await loadFullState();
      } else {
        setMemoryAuthToken(null);
        setAppState(null);
      }
    } catch (err) {
      setMemoryAuthToken(null);
      setAppState(null);
      setAuthError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [loadFullState]);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  // Real-time WebSocket connection once authenticated
  useEffect(() => {
    if (!appState?.user) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    let closed = false;
    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getMemoryAuthToken();
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws${qs}`);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (!msg?.event) return;
          if (msg.event === 'notification:new' || msg.event === 'invite:replay') {
            playDgpSfx(
              msg.event === 'invite:replay' ? 'envelope' : 'notify',
              appState.user.preferences.soundEnabled,
              appState.user.preferences.sfxVolume,
            );
          }

          // High-frequency events update only their own state slice. Avoid
          // fetching and rebuilding the complete campaign payload for chat,
          // dice, combat and character changes.
          if (msg.event === 'chat:message') {
            const message = msg.payload;
            if (message?.id && message?.channelId) {
              setAppState((current) => {
                if (!current || !current.messagesByChannel[message.channelId]) return current;
                const existing = current.messagesByChannel[message.channelId];
                if (existing.some((item) => item.id === message.id)) return current;
                return {
                  ...current,
                  messagesByChannel: {
                    ...current.messagesByChannel,
                    [message.channelId]: [...existing, message].slice(-100),
                  },
                };
              });
            }
            return;
          }

          if (msg.event === 'dice:roll' || msg.event === 'dice:update') {
            const roll = msg.payload;
            if (roll?.id) {
              setAppState((current) => {
                if (!current) return current;
                const withoutRoll = current.diceRolls.filter((item) => item.id !== roll.id);
                return { ...current, diceRolls: [roll, ...withoutRoll].slice(0, 60) };
              });
            }
            return;
          }

          if (msg.event === 'combat:update') {
            setAppState((current) => current ? { ...current, combat: msg.payload } : current);
            return;
          }

          if (msg.event === 'character:update') {
            const character = msg.payload;
            if (character?.id) {
              setAppState((current) => {
                if (!current) return current;
                const index = current.characters.findIndex((item) => item.id === character.id);
                const characters = [...current.characters];
                if (index >= 0) characters[index] = character;
                else characters.unshift(character);
                return { ...current, characters };
              });
            }
            return;
          }

          if (msg.event === 'character:delete') {
            const id = msg.payload?.id;
            if (id) {
              setAppState((current) => current
                ? { ...current, characters: current.characters.filter((item) => item.id !== id) }
                : current);
            }
            return;
          }

          if (msg.event === 'calendar:update') {
            const calendarEvent = msg.payload as AppStatePayload['calendarEvents'][number];
            if (calendarEvent?.id) {
              setAppState((current) => {
                if (!current) return current;
                const existingIndex = current.calendarEvents.findIndex((item) => item.id === calendarEvent.id);
                const calendarEvents = [...current.calendarEvents];
                if (existingIndex >= 0) calendarEvents[existingIndex] = calendarEvent;
                else calendarEvents.push(calendarEvent);
                calendarEvents.sort(
                  (a, b) => new Date(a.dateIso).getTime() - new Date(b.dateIso).getTime(),
                );
                return { ...current, calendarEvents };
              });
            }
            return;
          }

          if (msg.event === 'calendar:delete') {
            const id = msg.payload?.id;
            if (id) {
              setAppState((current) => current
                ? { ...current, calendarEvents: current.calendarEvents.filter((item) => item.id !== id) }
                : current);
            }
            return;
          }

          if (msg.event === 'notification:new') {
            const notification = msg.payload;
            if (notification?.id) {
              setAppState((current) => {
                if (!current || current.notifications.some((item) => item.id === notification.id)) return current;
                return { ...current, notifications: [notification, ...current.notifications].slice(0, 100) };
              });
            }
            return;
          }

          // Presence is frequent (connect/disconnect/profile status). Patch the
          // small user slice locally instead of reloading the entire campaign.
          if (msg.event === 'presence:update') {
            const payload = msg.payload ?? {};
            setAppState((current) => {
              if (!current) return current;
              const updatedUser = payload.user;
              const userId = payload.userId ?? updatedUser?.id;
              if (!userId) return current;
              const users = current.users.map((item) =>
                item.id === userId
                  ? {
                      ...item,
                      ...(updatedUser
                        ? {
                            username: updatedUser.username,
                            displayName: updatedUser.displayName,
                            avatarUrl: updatedUser.avatarUrl,
                            role: updatedUser.role,
                            status: updatedUser.status,
                          }
                        : { status: payload.status }),
                    }
                  : item,
              );
              const user =
                current.user.id === userId && updatedUser
                  ? { ...current.user, ...updatedUser }
                  : current.user;
              return { ...current, users, user };
            });
            return;
          }

          scheduleStateSync();
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (!closed) {
          setTimeout(() => {
            if (!closed) connect();
          }, 3000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      wsRef.current?.close();
      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [appState?.user?.id, scheduleStateSync]);

  const handlePlaySfx = useCallback(
    (kind: 'click' | 'envelope' | 'henshin' | 'dice') => {
      const enabled = appState?.user.preferences.soundEnabled ?? true;
      const vol = appState?.user.preferences.sfxVolume ?? 0.6;
      playDgpSfx(kind, enabled, vol);
    },
    [appState?.user.preferences.soundEnabled, appState?.user.preferences.sfxVolume],
  );

  const handleToggleSoundFromInvite = async () => {
    if (!appState) return;
    const nextSound = !appState.user.preferences.soundEnabled;
    await apiFetch('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({
        preferences: {
          ...appState.user.preferences,
          soundEnabled: nextSound,
        },
      }),
    }).catch(() => {});
    await loadFullState();
  };

  const handleCompleteInvite = async () => {
    if (!appState) return;
    await apiFetch('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({
        preferences: {
          ...appState.user.preferences,
          hasCompletedIntro: true,
          introSeenCount: (appState.user.preferences.introSeenCount || 0) + 1,
          lastInviteVersionSeen: appState.specialInvite.version,
        },
      }),
    }).catch(() => {});
    await loadFullState();
  };

  const handleLogout = async () => {
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setMemoryAuthToken(null);
    setAppState(null);
    setViewMode('spider_phone');
    await refreshBootstrap();
  };

  const handleSaveIndicator = (status: 'saving' | 'saved' | 'error') => {
    setSaveStatus(status);
    if (status === 'saved') {
      setTimeout(() => setSaveStatus('idle'), 2000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090B] flex flex-col items-center justify-center gap-4 text-zinc-300">
        <div className="h-16 w-16 p-2 rounded-full bg-black border border-[#D4AF37]/50 overflow-hidden flex items-center justify-center">
          <img
            src="/assets/aistudio/image_057add12.png"
            alt="Logo Desire Grand Prix"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        </div>
        <div className="text-sm font-display">Sincronizando sistema Desire Grand Dungeon...</div>
      </div>
    );
  }

  // 1) FIRST SCREEN: Login / Cadastro / Bootstrap (NEVER show envelope before authentication)
  if (!appState) {
    return (
      <AuthScreen
        hasMaster={authStatus.hasMaster}
        masterPasscodeConfigured={authStatus.masterPasscodeConfigured}
        requireApproval={authStatus.requireApproval}
        initialError={authError}
        onClearError={() => setAuthError(null)}
        onAuthenticated={refreshBootstrap}
      />
    );
  }

  // 2) SECOND SCREEN (POST-LOGIN): Interactive DGP Envelope for new users or Master-triggered replay
  const needsEnvelopeIntro =
    !autostart &&
    (!appState.user.preferences.hasCompletedIntro ||
      appState.specialInvite.version > (appState.user.preferences.lastInviteVersionSeen || 0));

  if (needsEnvelopeIntro) {
    return (
      <InvitationFlow
        userDisplayName={appState.user.displayName}
        userRole={appState.user.role}
        introSeenCount={appState.user.preferences.introSeenCount || 0}
        specialInvite={appState.specialInvite}
        rules={appState.rules}
        soundEnabled={appState.user.preferences.soundEnabled}
        onToggleSound={handleToggleSoundFromInvite}
        onComplete={handleCompleteInvite}
        onPlaySfx={(k) => handlePlaySfx(k)}
      />
    );
  }

  // Identify player's own character
  const myCharacter =
    appState.characters.find(
      (c) => c.ownerUserId === appState.user.id && !c.isNpc,
    ) || null;

  // 3) EXCLUSIVE MASTER PANEL VIEW
  if (appState.user.role === 'mestre' && viewMode === 'master_panel') {
    return (
      <Suspense fallback={<AppLoading />}>
        <MasterPanel
          state={appState}
          onReload={loadFullState}
          onBackToSpiderPhone={() => setViewMode('spider_phone')}
        />
      </Suspense>
    );
  }

  // 4) PRIMARY SPIDER PHONE INTERFACE (with integrated Character Creation in Ficha when pending)
  return (
    <Suspense fallback={<AppLoading />}>
      <SpiderPhoneShell
        state={appState}
        myCharacter={myCharacter}
        saveStatus={saveStatus}
        onSaveIndicator={handleSaveIndicator}
        onReload={loadFullState}
        onLogout={handleLogout}
        onOpenMasterPanel={() => setViewMode('master_panel')}
        onPlaySfx={(k) => handlePlaySfx(k)}
      />
    </Suspense>
  );
}
