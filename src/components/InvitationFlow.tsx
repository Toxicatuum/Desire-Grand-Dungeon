import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  FileSignature,
  FastForward,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DgpRuleChapter, SpecialInviteState, UserRole } from '../rpg/types';
import { DgpCornerFrame } from './DgpVisuals';

interface InvitationFlowProps {
  userDisplayName: string;
  userRole: UserRole;
  introSeenCount: number;
  specialInvite: SpecialInviteState;
  rules: DgpRuleChapter[];
  soundEnabled: boolean;
  onToggleSound: () => void;
  onComplete: () => Promise<void> | void;
  onPlaySfx: (kind: 'click' | 'envelope') => void;
}

type AnimPhase = 'idle' | 'tilting' | 'flap_open' | 'inner_glow' | 'letter_slide' | 'content';

export function InvitationFlow({
  userDisplayName,
  userRole,
  introSeenCount,
  specialInvite,
  rules,
  soundEnabled,
  onToggleSound,
  onComplete,
  onPlaySfx,
}: InvitationFlowProps) {
  const [phase, setPhase] = useState<AnimPhase>('idle');
  const [activeTab, setActiveTab] = useState<'carta' | 'rider' | 'desejo' | 'regras'>('carta');
  const [selectedRuleIdx, setSelectedRuleIdx] = useState(0);
  const [completing, setCompleting] = useState(false);

  const canSkip = introSeenCount > 0;
  const activeRule = rules[selectedRuleIdx] ?? rules[0];

  useEffect(() => {
    setPhase('idle');
    setActiveTab('carta');
  }, [specialInvite.version]);

  const triggerEnvelopeOpen = () => {
    if (phase !== 'idle') return;
    onPlaySfx('envelope');
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPhase('content');
      return;
    }

    setPhase('tilting');
    setTimeout(() => setPhase('flap_open'), 260);
    setTimeout(() => setPhase('inner_glow'), 620);
    setTimeout(() => setPhase('letter_slide'), 980);
    setTimeout(() => setPhase('content'), 1550);
  };

  const finishIntro = async () => {
    if (completing) return;
    setCompleting(true);
    onPlaySfx('click');
    await onComplete();
    setCompleting(false);
  };

  const isOpened = phase !== 'idle';
  const flapOpen = ['flap_open', 'inner_glow', 'letter_slide', 'content'].includes(phase);
  const glowVisible = ['inner_glow', 'letter_slide'].includes(phase);
  const letterSlid = phase === 'letter_slide';

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100 dgp-grid-bg relative overflow-hidden flex flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.12),transparent_65%)]"
      />

      {/* Top minimal bar */}
      <header className="relative z-20 w-full border-b border-white/10 bg-[#09090B]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 p-1 rounded-full bg-black border border-[#D4AF37]/50 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/image_057add12.png"
                alt="Logo oficial Desire Grand Prix"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base text-white truncate">
                Desire Grand Dungeon
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                Convocação para {userDisplayName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Silenciar efeitos sonoros' : 'Ativar efeitos sonoros'}
              className="min-h-[40px] min-w-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-white/15 text-xs text-zinc-300 hover:bg-white/5 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-zinc-500" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? 'Som Ativo' : 'Mudo'}</span>
            </button>

            {canSkip && (
              <button
                type="button"
                onClick={finishIntro}
                disabled={completing}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/20 text-white rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FastForward className="w-3.5 h-3.5 text-[#F5C542]" aria-hidden="true" />
                Pular Animação
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        <AnimatePresence mode="wait">
          {phase !== 'content' ? (
            <motion.section
              key="envelope-stage"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.35 }}
              className="w-full max-w-2xl text-center space-y-6"
            >
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-[0.26em] text-[#D4AF37] font-medium">
                  Transmissão Pessoal · Desire Grand Prix
                </div>
                <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
                  {specialInvite.title}
                </h1>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Toque no envelope oficial do Desire Grand Prix abaixo para revelar sua carta.
                </p>
              </div>

              {/* Interactive DGP Envelope — NO separate button */}
              <div className="pt-4 pb-6 flex justify-center">
                <motion.button
                  type="button"
                  onClick={triggerEnvelopeOpen}
                  disabled={isOpened}
                  aria-label="Envelope Oficial do Desire Grand Prix — clique para abrir"
                  whileHover={phase === 'idle' ? { y: -6, scale: 1.02 } : undefined}
                  whileTap={phase === 'idle' ? { scale: 0.98 } : undefined}
                  animate={
                    phase === 'tilting'
                      ? { rotateZ: [-1.5, 1.5, 0], scale: 1.03 }
                      : { rotateZ: 0, scale: isOpened ? 1.03 : 1 }
                  }
                  transition={{ duration: 0.35 }}
                  className="group relative w-full max-w-[460px] aspect-[1.52/1] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542] rounded-xl"
                  style={{ perspective: '1100px' }}
                >
                  {/* Golden/Holographic interior glow */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={
                      glowVisible
                        ? { opacity: 1, scale: 1.15 }
                        : { opacity: 0, scale: 0.85 }
                    }
                    transition={{ duration: 0.45 }}
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-6 rounded-3xl bg-[radial-gradient(circle,rgba(245,197,66,0.55)_0%,rgba(212,175,55,0.18)_45%,transparent_72%)] blur-xl z-0"
                  />

                  {/* Sliding Letter rising from inside the envelope */}
                  <motion.div
                    initial={{ y: 24, opacity: 0 }}
                    animate={
                      letterSlid
                        ? { y: -96, opacity: 1 }
                        : glowVisible
                          ? { y: -14, opacity: 0.9 }
                          : { y: 24, opacity: 0 }
                    }
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    className="pointer-events-none absolute inset-x-6 top-4 bottom-8 z-10 rounded-lg bg-gradient-to-b from-zinc-100 via-white to-zinc-200 border-2 border-[#D4AF37] shadow-[0_0_30px_rgba(212,175,55,0.45)] p-4 flex flex-col items-center justify-center text-zinc-900"
                  >
                    <div className="h-10 w-10 p-1 rounded-full bg-black border border-[#D4AF37]/60 overflow-hidden flex items-center justify-center mb-1.5">
                      <img
                        src="/assets/aistudio/image_057add12.png"
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="text-[10px] uppercase tracking-[0.22em] font-bold text-[#9a7611]">
                      Desire Grand Prix
                    </div>
                    <div className="font-display font-bold text-sm text-zinc-950">
                      Convocação de {userDisplayName}
                    </div>
                  </motion.div>

                  {/* Envelope Body (styled directly from official DGP envelope reference) */}
                  <div className="relative z-20 w-full h-full rounded-xl overflow-hidden border border-[#D4AF37]/60 bg-zinc-950 shadow-[0_24px_60px_rgba(0,0,0,0.8)] group-hover:border-[#F5C542] group-hover:shadow-[0_0_40px_rgba(212,175,55,0.3)] transition-all duration-300">
                    <img
                      src="/assets/aistudio/image_1b16dc4f.png"
                      alt="Envelope oficial preto, branco e dourado do Desire Grand Prix"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center opacity-95"
                    />

                    {/* Subtle diagonal sheen on hover */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-tr from-transparent via-[#F5C542]/15 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    />

                    {/* Top Interactive Flap (3D hinge rotation) */}
                    <motion.div
                      initial={false}
                      animate={
                        flapOpen
                          ? { rotateX: -165, opacity: 0.88 }
                          : { rotateX: 0, opacity: 1 }
                      }
                      transition={{ duration: 0.48, ease: [0.4, 0, 0.2, 1] }}
                      style={{
                        transformOrigin: 'top center',
                        transformStyle: 'preserve-3d',
                      }}
                      className="absolute inset-x-0 top-0 h-[54%] z-30 pointer-events-none"
                    >
                      <div
                        className="w-full h-full bg-gradient-to-b from-zinc-900 via-zinc-950 to-black border-b-2 border-[#D4AF37]/70 shadow-lg"
                        style={{
                          clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
                        }}
                      />
                      {/* Official DGP Seal at tip of flap */}
                      <div className="absolute left-1/2 bottom-1 -translate-x-1/2 translate-y-1/2 w-12 h-12 p-1.5 rounded-full bg-black border-2 border-[#F5C542] shadow-[0_0_18px_rgba(212,175,55,0.65)] overflow-hidden flex items-center justify-center">
                        <img
                          src="/assets/aistudio/image_057add12.png"
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    </motion.div>

                    {/* Inner Golden Light Spill at seam when flap opens */}
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={glowVisible ? { opacity: 1 } : { opacity: 0 }}
                      transition={{ duration: 0.3 }}
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#F5C542]/65 via-[#D4AF37]/20 to-transparent z-20 pointer-events-none"
                    />
                  </div>
                </motion.button>
              </div>
            </motion.section>
          ) : (
            <motion.section
              key="letter-content"
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.4 }}
              className="w-full max-w-4xl"
            >
              <DgpCornerFrame className="p-6 sm:p-8 bg-zinc-950/95 backdrop-blur-xl space-y-6 shadow-2xl">
                {/* Letter Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#D4AF37] font-medium">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      <span>Carta Oficial de Convocação</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{userRole}</span>
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                      {specialInvite.subtitle}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={finishIntro}
                    disabled={completing}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] transition-colors whitespace-nowrap shrink-0"
                  >
                    {completing ? 'Abrindo Spider Phone...' : 'Acessar Spider Phone'}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Letter Section Tabs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'carta' as const, label: 'Convite DGP', icon: Sparkles },
                    { id: 'rider' as const, label: 'Criação do Rider', icon: ShieldCheck },
                    { id: 'desejo' as const, label: 'Cartão de Desejo', icon: FileSignature },
                    { id: 'regras' as const, label: 'Regras & Tutoriais', icon: BookOpen },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          onPlaySfx('click');
                          setActiveTab(tab.id);
                        }}
                        className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                          active
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#F5C542]'
                            : 'bg-zinc-900/70 border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Tab Content */}
                {activeTab === 'carta' && (
                  <div className="grid md:grid-cols-[1.25fr_0.9fr] gap-6 items-center">
                    <div className="space-y-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
                      <p className="text-white font-medium">
                        Saudações, <span className="text-[#F5C542]">{userDisplayName}</span>.
                      </p>
                      <p className="whitespace-pre-line">{specialInvite.message}</p>
                      <div className="p-4 bg-zinc-900/80 border border-[#D4AF37]/30 rounded-xl space-y-2 text-xs sm:text-sm text-zinc-300">
                        <div className="font-semibold text-[#F5C542]">
                          Fluxo Inicial do Candidato:
                        </div>
                        <div>1. Acesse o Terminal Spider Phone oficial.</div>
                        <div>
                          2. Abra o aplicativo <strong className="text-white">Ficha</strong> para
                          definir seu Rider e seus atributos (1d6-1).
                        </div>
                        <div>
                          3. Registre o seu objetivo secreto no{' '}
                          <strong className="text-white">Cartão de Desejo</strong>.
                        </div>
                      </div>
                    </div>

                    <div className="bg-zinc-900/70 border border-white/10 p-5 rounded-xl text-center space-y-3">
                      <img
                        src="/assets/aistudio/image_b53bd70f.png"
                        alt="Dispositivo Spider Phone do Desire Grand Prix"
                        referrerPolicy="no-referrer"
                        className="h-52 w-auto mx-auto object-contain"
                      />
                      <div className="text-xs font-semibold text-white">
                        Spider Phone Designado
                      </div>
                      <p className="text-xs text-zinc-400">
                        Seu comunicador tático para missões, notificações, inventário, rolagens D12 e
                        classificação do torneio.
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === 'rider' && (
                  <div className="space-y-4 text-sm text-zinc-300">
                    <h3 className="font-display text-xl font-bold text-[#F5C542]">
                      Instruções para Criação do Rider
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1.5">
                        <div className="font-semibold text-white">Atributos Iniciais (1d6 - 1)</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          Cada um dos quatro atributos (Mental, Físico, Agilidade e Foco) varia
                          naturalmente de 0 a 6. Na criação inicial, role 1d6 - 1 por atributo.
                        </p>
                      </div>
                      <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1.5">
                        <div className="font-semibold text-white">Driver & Rider Kick</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          Jogadores iniciam com o Desire Driver e apenas o golpe finalizador Rider
                          Kick na Entry Form. Administradores utilizam Vision ou Zillion Driver.
                        </p>
                      </div>
                      <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1.5">
                        <div className="font-semibold text-white">Formas & Bônus (+4 Máx.)</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          Cada bônus de transformação em Formas Rider é limitado a +4 por atributo.
                          Raise Buckles desbloqueiam técnicas e bônus adicionais.
                        </p>
                      </div>
                      <div className="p-4 bg-zinc-900/70 border border-white/10 rounded-xl space-y-1.5">
                        <div className="font-semibold text-white">Recursos Derivados</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          PV = 10 + (Físico × 2) · PE = 5 + (Foco × 2) · Defesa = 7 + Físico. Todos
                          atualizam automaticamente durante a transformação.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'desejo' && (
                  <div className="space-y-4 text-sm text-zinc-300">
                    <h3 className="font-display text-xl font-bold text-[#F5C542]">
                      Orientações sobre o Cartão de Desejo
                    </h3>
                    <div className="p-5 bg-zinc-900/80 border border-[#D4AF37]/30 rounded-xl space-y-3 leading-relaxed">
                      <p>
                        Todo participante do Desire Grand Prix recebe um{' '}
                        <strong className="text-white">Cartão de Desejo</strong> antes da primeira
                        rodada. O que você escrever será selado e mantido em sigilo absoluto dos
                        demais jogadores.
                      </p>
                      <p className="text-xs sm:text-sm text-zinc-400">
                        Apenas você (no momento do preenchimento), os Administradores do DGP e o
                        Mestre da campanha podem visualizar o desejo registrado. Escolha algo que
                        motive seu personagem a lutar até o fim do torneio.
                      </p>
                    </div>
                  </div>
                )}

                {activeTab === 'regras' && (
                  <div className="grid md:grid-cols-[240px_1fr] gap-4">
                    <div className="space-y-1.5">
                      {rules.map((ch, idx) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            onPlaySfx('click');
                            setSelectedRuleIdx(idx);
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors ${
                            idx === selectedRuleIdx
                              ? 'bg-[#D4AF37]/15 border-[#D4AF37]/60 text-white font-semibold'
                              : 'bg-zinc-900/60 border-white/10 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {ch.title}
                        </button>
                      ))}
                    </div>
                    <div className="p-4 bg-zinc-900/60 border border-white/10 rounded-xl space-y-2 max-h-72 overflow-y-auto">
                      {activeRule && (
                        <>
                          <div className="font-display font-bold text-base text-[#F5C542]">
                            {activeRule.title}
                          </div>
                          <p className="text-xs text-zinc-400">{activeRule.summary}</p>
                          <div className="text-xs sm:text-sm text-zinc-200 whitespace-pre-line leading-relaxed pt-2 border-t border-white/10">
                            {activeRule.content}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </DgpCornerFrame>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
