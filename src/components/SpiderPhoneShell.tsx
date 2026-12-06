import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  Crown,
  Dices,
  FileText,
  Home,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import type { AppStatePayload } from '../lib/api';
import { getCharacterStats } from '../rpg/rules';
import type { Character } from '../rpg/types';
import { AvatarImage, RoleTextLabel } from './DgpVisuals';
import {
  SpiderPhoneIdCoreCrest,
  SpiderPhoneKeyIcon,
  type SpiderKeyVariant,
} from './SpiderPhoneIcons';

// Keep the shell lightweight. Feature modules are downloaded only when their
// screen is opened; screens from the same feature file share one browser chunk.
const CharacterCreationWizard = lazy(() =>
  import('./CharacterCreationWizard').then((module) => ({
    default: module.CharacterCreationWizard,
  })),
);
const MessagesApp = lazy(() =>
  import('./SpiderPhoneAppsPart1').then((module) => ({ default: module.MessagesApp })),
);
const SettingsApp = lazy(() =>
  import('./SpiderPhoneAppsPart1').then((module) => ({ default: module.SettingsApp })),
);
const DgpManualApp = lazy(() =>
  import('./SpiderPhoneAppsPart1').then((module) => ({ default: module.DgpManualApp })),
);
const MissionsApp = lazy(() =>
  import('./SpiderPhoneAppsPart1').then((module) => ({ default: module.MissionsApp })),
);
const InventoryApp = lazy(() =>
  import('./SpiderPhoneAppsPart1').then((module) => ({ default: module.InventoryApp })),
);
const CharacterSheetApp = lazy(() =>
  import('./SpiderPhoneAppsPart2').then((module) => ({ default: module.CharacterSheetApp })),
);
const RankingApp = lazy(() =>
  import('./SpiderPhoneAppsPart2').then((module) => ({ default: module.RankingApp })),
);
const DiceRollerApp = lazy(() =>
  import('./SpiderPhoneAppsPart2').then((module) => ({ default: module.DiceRollerApp })),
);
const CalendarApp = lazy(() =>
  import('./SpiderPhoneAppsPart2').then((module) => ({ default: module.CalendarApp })),
);
const NotificationsApp = lazy(() =>
  import('./SpiderPhoneAppsPart2').then((module) => ({ default: module.NotificationsApp })),
);
const AdminWishesView = lazy(() =>
  import('./SpiderPhoneAppsPart2').then((module) => ({ default: module.AdminWishesView })),
);
const LiveCombatBanner = lazy(() =>
  import('./SpiderPhoneAppsPart2').then((module) => ({ default: module.LiveCombatBanner })),
);

export type PhoneAppId =
  | 'home'
  | 'mensagens'
  | 'configuracoes'
  | 'dgp'
  | 'missoes'
  | 'inventario'
  | 'ficha'
  | 'classificacao'
  | 'dados'
  | 'calendario'
  | 'notificacoes'
  | 'desejos';

interface SpiderPhoneShellProps {
  state: AppStatePayload;
  myCharacter: Character | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onSaveIndicator: (s: 'saving' | 'saved' | 'error') => void;
  onReload: () => Promise<void>;
  onLogout: () => void;
  onOpenMasterPanel: () => void;
  onPlaySfx: (kind: 'click' | 'henshin' | 'dice') => void;
}

interface KeypadButtonDef {
  keyId: string;
  targetApp: PhoneAppId | 'master_panel';
  label: string;
  variant: SpiderKeyVariant;
  badge?: number;
}

export function SpiderPhoneShell({
  state,
  myCharacter,
  saveStatus,
  onSaveIndicator,
  onReload,
  onLogout,
  onOpenMasterPanel,
  onPlaySfx,
}: SpiderPhoneShellProps) {
  const needsCharacterSetup =
    state.user.role !== 'mestre' && (!myCharacter || !myCharacter.wishSubmitted);

  const [activeApp, setActiveApp] = useState<PhoneAppId>(
    needsCharacterSetup ? 'ficha' : 'home',
  );
  const [mobileScreen, setMobileScreen] = useState<PhoneAppId>(
    needsCharacterSetup ? 'ficha' : 'home',
  );
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 1024px)');
    const updateLayout = () => setIsDesktop(mediaQuery.matches);
    updateLayout();
    mediaQuery.addEventListener('change', updateLayout);
    return () => mediaQuery.removeEventListener('change', updateLayout);
  }, []);

  useEffect(() => {
    if (needsCharacterSetup) {
      setActiveApp('ficha');
    }
  }, [needsCharacterSetup]);

  const unreadNotifications = state.notifications.filter((n) => !n.isRead).length;
  const wallpaperClass =
    state.user.preferences.wallpaper === 'dgp-diagonal'
      ? 'dgp-diagonal-bg'
      : state.user.preferences.wallpaper === 'pure-black'
        ? 'bg-black'
        : state.user.preferences.wallpaper === 'crimson-arena'
          ? 'bg-[#12090B]'
          : 'bg-[#09090B] dgp-grid-bg';

  const topCenterKeys: KeypadButtonDef[] = [
    { keyId: 'top-dgp', targetApp: 'dgp', label: 'DGP', variant: 'dgp' },
    { keyId: 'top-ficha', targetApp: 'ficha', label: 'Ficha', variant: 'ficha_visor' },
  ];

  const mainGridKeys: KeypadButtonDef[] = [
    { keyId: 'g-msg', targetApp: 'mensagens', label: 'Mensagens', variant: 'mensagens' },
    { keyId: 'g-home', targetApp: 'home', label: 'Início', variant: 'home' },
    { keyId: 'g-cfg', targetApp: 'configuracoes', label: 'Ajustes', variant: 'configuracoes' },
    { keyId: 'g-mis', targetApp: 'missoes', label: 'Missões', variant: 'missoes' },
    { keyId: 'g-inv', targetApp: 'inventario', label: 'Inventário', variant: 'inventario' },
    {
      keyId: 'g-not',
      targetApp: 'notificacoes',
      label: 'Alertas',
      variant: 'notificacoes',
      badge: unreadNotifications,
    },
    { keyId: 'g-rnk', targetApp: 'classificacao', label: 'Ranking', variant: 'classificacao' },
    { keyId: 'g-dic', targetApp: 'dados', label: 'Dados', variant: 'dados' },
    { keyId: 'g-cal', targetApp: 'calendario', label: 'Agenda', variant: 'calendario' },
    { keyId: 'g-prf', targetApp: 'ficha', label: 'Rider', variant: 'perfil' },
    state.user.role === 'admin' || state.user.role === 'mestre'
      ? { keyId: 'g-wis', targetApp: 'desejos', label: 'Desejos', variant: 'desejos' }
      : { keyId: 'g-man', targetApp: 'dgp', label: 'Regras', variant: 'dgp' },
    state.user.role === 'mestre'
      ? { keyId: 'g-gm', targetApp: 'master_panel', label: 'Mestre', variant: 'mestre' }
      : { keyId: 'g-hom2', targetApp: 'home', label: 'Painel', variant: 'home' },
  ];

  const selectApp = (target: PhoneAppId | 'master_panel') => {
    onPlaySfx('click');
    if (target === 'master_panel') {
      onOpenMasterPanel();
      return;
    }
    setActiveApp(target);
    setMobileScreen(target);
  };

  const myStats = myCharacter ? getCharacterStats(myCharacter) : null;

  const renderHomeOverview = () => (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="text-xs text-[#D4AF37] font-medium">
            Spider Phone · Terminal Oficial do Participante
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            {myCharacter ? myCharacter.riderName || myCharacter.civilName : state.user.displayName}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => selectApp('ficha')}
            className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg hover:bg-[#F5C542] transition-colors"
          >
            {myCharacter ? 'Abrir Ficha Rider' : 'Criar Personagem'}
          </button>
          <button
            type="button"
            onClick={() => selectApp('dados')}
            className="px-4 py-2 text-xs font-semibold bg-zinc-900 border border-white/15 text-white rounded-lg hover:bg-zinc-800 transition-colors"
          >
            Rolar D12
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1">
          <div className="text-xs text-zinc-400">Missões Ativas</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {state.missions.filter((m) => m.status === 'disponivel' || m.status === 'em_andamento').length}
          </div>
          <button
            type="button"
            onClick={() => selectApp('missoes')}
            className="text-xs text-[#F5C542] hover:underline"
          >
            Ver missões
          </button>
        </div>
        <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1">
          <div className="text-xs text-zinc-400">Notificações Não Lidas</div>
          <div className="font-mono text-2xl font-bold text-[#F5C542] tabular-nums">
            {unreadNotifications}
          </div>
          <button
            type="button"
            onClick={() => selectApp('notificacoes')}
            className="text-xs text-[#F5C542] hover:underline"
          >
            Abrir alertas
          </button>
        </div>
        <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1">
          <div className="text-xs text-zinc-400">Pontuação DGP</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {myCharacter ? `${myCharacter.score} pts` : '—'}
          </div>
          <button
            type="button"
            onClick={() => selectApp('classificacao')}
            className="text-xs text-[#F5C542] hover:underline"
          >
            Ver classificação
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="font-display font-bold text-base text-white">Últimos Comunicados DGP</h3>
        {state.announcements.length === 0 ? (
          <p className="text-xs text-zinc-400">Nenhum comunicado recente.</p>
        ) : (
          <div className="space-y-2.5">
            {state.announcements.slice(0, 3).map((a) => (
              <div
                key={a.id}
                className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1"
              >
                <div className="text-xs text-[#D4AF37] font-semibold">
                  {a.category} · {a.authorName}
                </div>
                <div className="font-display font-bold text-sm text-white">{a.title}</div>
                <p className="text-xs text-zinc-300">{a.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderAppContent = (id: PhoneAppId) => {
    switch (id) {
      case 'home':
        return renderHomeOverview();
      case 'mensagens':
        return (
          <MessagesApp
            state={state}
            onReload={onReload}
            onSaveIndicator={onSaveIndicator}
          />
        );
      case 'configuracoes':
        return (
          <SettingsApp
            state={state}
            onReload={onReload}
            onLogout={onLogout}
            onSaveIndicator={onSaveIndicator}
          />
        );
      case 'dgp':
        return <DgpManualApp state={state} />;
      case 'missoes':
        return (
          <MissionsApp state={state} myCharacter={myCharacter} onReload={onReload} />
        );
      case 'inventario':
        return <InventoryApp state={state} myCharacter={myCharacter} />;
      case 'ficha':
        if (needsCharacterSetup) {
          return (
            <CharacterCreationWizard
              mode="player"
              embedded
              userRole={state.user.role}
              userDisplayName={state.user.displayName}
              existingCharacter={myCharacter}
              onCharacterReady={async () => {
                await onReload();
              }}
            />
          );
        }
        return (
          <CharacterSheetApp
            state={state}
            myCharacter={myCharacter}
            onReload={onReload}
            onSaveIndicator={onSaveIndicator}
            onPlaySfx={(k) => onPlaySfx(k)}
          />
        );
      case 'classificacao':
        return <RankingApp state={state} />;
      case 'dados':
        return (
          <DiceRollerApp
            state={state}
            myCharacter={myCharacter}
            onReload={onReload}
            onPlaySfx={(k) => onPlaySfx(k)}
          />
        );
      case 'calendario':
        return <CalendarApp state={state} onReload={onReload} />;
      case 'notificacoes':
        return <NotificationsApp state={state} onReload={onReload} />;
      case 'desejos':
        return state.user.role === 'admin' || state.user.role === 'mestre' ? (
          <AdminWishesView state={state} />
        ) : null;
      default:
        return renderHomeOverview();
    }
  };

  const renderSpiderPhoneChassis = (currentOpen: PhoneAppId, compact = false) => (
    <div
      className={`relative rounded-[2rem] border-2 border-zinc-400/50 bg-gradient-to-b from-zinc-300/20 via-zinc-900 to-black p-3 shadow-[0_24px_60px_rgba(0,0,0,0.85)] ${
        compact ? 'max-w-[380px] mx-auto w-full' : ''
      }`}
    >
      {/* Metallic outer shoulder frames echoing image_b53bd70f.png */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-1 top-12 bottom-12 w-2 rounded-l-full bg-gradient-to-b from-zinc-400 via-zinc-200 to-zinc-500 opacity-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-1 top-12 bottom-12 w-2 rounded-r-full bg-gradient-to-b from-zinc-400 via-zinc-200 to-zinc-500 opacity-75"
      />

      <div className="rounded-[1.45rem] bg-zinc-950 border border-white/15 p-3.5 space-y-3.5">
        {/* Circular ID Core Visor */}
        <div className="flex flex-col items-center pt-1 pb-2.5 border-b border-white/10">
          <SpiderPhoneIdCoreCrest
            color={myCharacter?.riderColor || '#D4AF37'}
            symbol={myCharacter?.idCoreSymbol || 'DGP'}
          />
          <div className="mt-2 font-display font-bold text-xs tracking-wider uppercase text-white">
            Spider Phone
          </div>
          {myCharacter && myStats ? (
            <div className="font-mono text-[11px] text-zinc-400 mt-0.5">
              PV {myCharacter.pvCurrent}/{myStats.pvMax} · PE {myCharacter.peCurrent}/
              {myStats.peMax}
            </div>
          ) : (
            <div className="text-[11px] text-[#D4AF37]">Terminal Oficial DGP</div>
          )}
        </div>

        {/* Mini Portrait Strip if Rider active */}
        {myCharacter && (
          <div className="px-2.5 py-2 rounded-xl bg-zinc-900/90 border border-white/10 flex items-center gap-2.5">
            <AvatarImage
              src={
                myCharacter.isTransformed
                  ? myCharacter.riderAvatarUrl || myCharacter.civilAvatarUrl
                  : myCharacter.civilAvatarUrl
              }
              alt={myCharacter.riderName || myCharacter.civilName}
              fallbackText={myCharacter.riderName || myCharacter.civilName}
              accentColor={myCharacter.riderColor}
              className="w-8 h-8 rounded-lg shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">
                {myCharacter.isTransformed ? myCharacter.riderName : myCharacter.civilName}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">{myCharacter.driver}</div>
            </div>
          </div>
        )}

        {/* Top Center Dual Keys (DGP + Rider Visor) */}
        <div className="grid grid-cols-2 gap-2 max-w-[190px] mx-auto">
          {topCenterKeys.map((k) => {
            const isSelected = currentOpen === k.targetApp;
            return (
              <motion.button
                key={k.keyId}
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => selectApp(k.targetApp)}
                aria-label={k.label}
                className={`min-h-[48px] flex flex-col items-center justify-center p-1 rounded-xl border transition-colors ${
                  isSelected
                    ? 'border-[#F5C542] bg-[#D4AF37]/15 shadow-[0_0_12px_rgba(212,175,55,0.35)]'
                    : 'border-white/10 bg-zinc-900/80 hover:border-white/25'
                }`}
              >
                <SpiderPhoneKeyIcon variant={k.variant} className="w-11 h-8" />
                <span className="text-[10px] font-semibold text-zinc-200 mt-0.5">{k.label}</span>
              </motion.button>
            );
          })}
        </div>

        {/* 4-Column Tactile Circuit Keypad Grid (exact official Spider Phone layout) */}
        <nav
          aria-label="Teclado de Aplicativos do Spider Phone"
          className="relative rounded-xl border border-sky-400/25 bg-[#071122] p-2"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(56,189,248,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.14) 1px, transparent 1px)',
            backgroundSize: '25% 33.33%',
          }}
        >
          <div className="grid grid-cols-4 gap-1.5">
            {mainGridKeys.map((k) => {
              const isSelected = currentOpen === k.targetApp;
              return (
                <motion.button
                  key={k.keyId}
                  type="button"
                  whileHover={{ scale: 1.06, y: -1 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => selectApp(k.targetApp)}
                  aria-label={k.label}
                  className={`relative min-h-[54px] flex flex-col items-center justify-center rounded-lg p-1 transition-all ${
                    isSelected
                      ? 'bg-[#D4AF37]/20 ring-1 ring-[#F5C542] shadow-[0_0_10px_rgba(245,197,66,0.35)]'
                      : 'hover:bg-white/5'
                  }`}
                >
                  <SpiderPhoneKeyIcon variant={k.variant} className="w-10 h-7 sm:w-11 sm:h-8" />
                  <span className="text-[9px] font-semibold text-zinc-200 mt-0.5 leading-tight truncate max-w-full">
                    {k.label}
                  </span>
                  {k.badge ? (
                    <span className="absolute -top-0.5 right-0.5 px-1 rounded-full bg-red-600 text-white font-mono text-[9px] font-bold leading-tight">
                      {k.badge}
                    </span>
                  ) : null}
                </motion.button>
              );
            })}
          </div>
        </nav>
      </div>
      )}
    </div>
  );

  return (
    <div className={`min-h-[100dvh] ${wallpaperClass} text-zinc-100 flex flex-col`}>
      {/* Top 3-zone bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090B]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="h-8 w-8 sm:h-9 sm:w-9 p-1 rounded-full bg-black border border-[#D4AF37]/50 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/image_057add12.png"
                alt="Logo Desire Grand Prix"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <span className="font-display font-bold text-sm sm:text-base lg:text-lg text-white truncate">
              {state.config.campaignName}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-zinc-400 shrink-0">
            <span>{state.user.displayName}</span>
            <span aria-hidden="true">·</span>
            <RoleTextLabel role={state.user.role} />
            <span aria-hidden="true">·</span>
            <span className="text-zinc-300">
              {saveStatus === 'saving'
                ? 'Salvando...'
                : saveStatus === 'error'
                  ? 'Erro ao salvar'
                  : 'Salvo'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {(state.user.role === 'admin' || state.user.role === 'mestre') && (
              <button
                type="button"
                onClick={() => selectApp('desejos')}
                className="px-2.5 sm:px-3 py-1.5 text-xs font-medium bg-zinc-900 hover:bg-zinc-800 border border-[#D4AF37]/40 text-[#F5C542] rounded-lg whitespace-nowrap"
              >
                Desejos<span className="hidden sm:inline"> DGP</span>
              </button>
            )}
            {state.user.role === 'mestre' && (
              <button
                type="button"
                onClick={onOpenMasterPanel}
                className="px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold bg-[#D4AF37] hover:bg-[#F5C542] text-black rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="hidden sm:inline">Painel do </span>Mestre
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {needsCharacterSetup && (
        <div className="bg-[#D4AF37]/15 border-b border-[#D4AF37]/40 px-4 py-2.5 text-center text-xs text-[#F5C542] flex items-center justify-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {!myCharacter
              ? 'Complete sua Ficha de Rider abaixo e sele seu Cartão de Desejo para liberar o perfil oficial.'
              : 'Sua ficha foi criada! Finalize selando o seu Cartão de Desejo na aba Ficha.'}
          </span>
        </div>
      )}

      {/* Render only one responsive tree: CSS-hidden React trees still mount and run effects. */}
      {isDesktop ? (
      <div className="grid grid-cols-[320px_1fr] gap-6 max-w-7xl w-full mx-auto px-6 py-6 flex-1 items-start">
        <aside className="sticky top-20">{renderSpiderPhoneChassis(activeApp)}</aside>

        <main className="space-y-5 min-w-0">
          {state.combat.isActive && (
            <Suspense fallback={null}>
              {state.combat.isActive && (
          <Suspense fallback={null}>
            <LiveCombatBanner state={state} />
          </Suspense>
        )}
            </Suspense>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeApp}
              initial={{ opacity: 0, scale: 0.98, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: -8 }}
              transition={{ duration: 0.2 }}
              className="bg-zinc-950/80 border border-white/10 rounded-2xl p-6 shadow-xl"
            >
              <Suspense fallback={<div className="py-12 text-center text-sm text-zinc-400">Carregando tela...</div>}>
                {renderAppContent(activeApp)}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      ) : (
      {/* MOBILE LAYOUT (< 1024px): Authentic Spider Phone Device Home & Animated App Views */}
      <div className="flex-1 flex flex-col pb-20 px-4 py-4 space-y-4">
        <LiveCombatBanner state={state} />

        <AnimatePresence mode="wait">
          {mobileScreen === 'home' ? (
            <motion.div
              key="mobile-home"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="space-y-3"
            >
              {renderSpiderPhoneChassis('home', true)}
            </motion.div>
          ) : (
            <motion.div
              key={`mobile-${mobileScreen}`}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="space-y-3"
            >
              <button
                type="button"
                onClick={() => {
                  onPlaySfx('click');
                  setMobileScreen('home');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-zinc-900 border border-white/10 rounded-lg text-zinc-200 min-h-[44px]"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                Tela Inicial do Spider Phone
              </button>
              <div className="bg-zinc-950/90 border border-white/10 rounded-2xl p-4">
                <Suspense fallback={<div className="py-12 text-center text-sm text-zinc-400">Carregando tela...</div>}>
                  {renderAppContent(mobileScreen)}
                </Suspense>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact mobile bottom nav */}
        <nav
          aria-label="Navegação rápida móvel"
          className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#09090B]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-4 items-center px-2"
        >
          {(
            [
              ['home', 'Início', Home],
              ['ficha', 'Ficha', FileText],
              ['dados', 'Dados', Dices],
              ['mensagens', 'Chat', MessageSquare],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => selectApp(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                mobileScreen === id ? 'text-[#F5C542]' : 'text-zinc-400'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
      )}
    </div>
  );
}
