import React, { useEffect, useState } from 'react';
import { Crown, KeyRound, LogIn, Sparkles, UserPlus } from 'lucide-react';
import { motion } from 'motion/react';
import { apiFetch, setMemoryAuthToken } from '../lib/api';
import { DgpCornerFrame } from './DgpVisuals';

interface AuthScreenProps {
  hasMaster: boolean;
  masterPasscodeConfigured: boolean;
  requireApproval: boolean;
  initialError?: string | null;
  onClearError?: () => void;
  onAuthenticated: () => void;
}

export function AuthScreen({
  hasMaster,
  masterPasscodeConfigured,
  requireApproval,
  initialError = null,
  onClearError,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'recover' | 'bootstrap'>(
    hasMaster ? 'login' : 'bootstrap',
  );
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [envPasscode, setEnvPasscode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (hasMaster && mode === 'bootstrap') {
      setMode('login');
    } else if (!hasMaster && mode !== 'bootstrap') {
      setMode('bootstrap');
    }
  }, [hasMaster, mode]);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    onClearError?.();
    setBusy(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setMemoryAuthToken(res.token);
      onAuthenticated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrapMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    onClearError?.();
    setBusy(true);
    try {
      const res = await apiFetch<{ token: string; recoveryCode: string }>(
        '/api/auth/bootstrap-master',
        {
          method: 'POST',
          body: JSON.stringify({ username, email, displayName, password, envPasscode }),
        },
      );
      setMemoryAuthToken(res.token);
      setIssuedRecoveryCode(res.recoveryCode);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        token?: string;
        recoveryCode: string;
        pendingApproval?: boolean;
        message?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, displayName, password }),
      });
      if (res.pendingApproval) {
        setInfoMessage(
          `${res.message} Código de recuperação pessoal: ${res.recoveryCode}. Guarde este código.`,
        );
      } else if (res.token) {
        setMemoryAuthToken(res.token);
        setIssuedRecoveryCode(res.recoveryCode);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/recover-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, recoveryCode, newPassword }),
      });
      setInfoMessage(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (issuedRecoveryCode) {
    return (
      <div className="min-h-[100dvh] bg-[#09090B] dgp-grid-bg relative overflow-hidden flex items-center justify-center p-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(212,175,55,0.16),transparent_60%)]"
        />
        <DgpCornerFrame className="relative z-10 max-w-md w-full p-8 bg-zinc-950/95 backdrop-blur-md space-y-5 text-center shadow-2xl">
          <div className="h-16 w-16 p-2 mx-auto rounded-full bg-black border border-[#D4AF37]/50 overflow-hidden flex items-center justify-center">
            <img
              src="/assets/aistudio/image_057add12.png"
              alt="Logo DGP"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <h2 className="font-display text-2xl font-bold text-white">
            Conta Registrada no DGP
          </h2>
          <p className="text-sm text-zinc-300">
            Guarde seu código pessoal de recuperação de senha. Ele permite redefinir sua senha a
            qualquer momento sem depender de e-mail externo.
          </p>
          <div className="py-3 px-4 bg-zinc-900 border border-[#D4AF37]/50 rounded-lg font-mono text-2xl font-bold tracking-widest text-[#F5C542]">
            {issuedRecoveryCode}
          </div>
          <button
            type="button"
            onClick={onAuthenticated}
            className="w-full min-h-[44px] py-3 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] transition-colors"
          >
            Continuar para o Desire Grand Prix
          </button>
        </DgpCornerFrame>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#09090B] dgp-grid-bg relative overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6">
      {/* Futuristic geometric prism & ambient gold halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.15),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(255,255,255,0.05),transparent_50%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D4AF37]/50 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[540px] h-[540px] rounded-full border border-[#D4AF37]/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[780px] h-[780px] rotate-45 border border-white/[0.03]"
      />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 w-full max-w-md space-y-5"
      >
        {/* Top futuristic emblem & title */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center relative">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-[#D4AF37]/20 blur-xl"
            />
            <div className="relative h-20 w-20 p-2 rounded-full bg-black border border-[#D4AF37]/60 overflow-hidden flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.35)]">
              <img
                src="/assets/aistudio/image_057add12.png"
                alt="Logo Desire Grand Prix"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="text-[11px] uppercase tracking-[0.26em] text-[#D4AF37] font-medium">
            Desire Grand Prix · Portal Oficial
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Desire Grand Dungeon
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            {mode === 'bootstrap'
              ? 'Configuração inicial da entidade Mestre da campanha.'
              : 'Autentique-se para receber sua convocação DGP e acessar o Spider Phone.'}
          </p>
        </div>

        <DgpCornerFrame className="w-full p-6 sm:p-7 bg-zinc-950/90 backdrop-blur-xl space-y-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>
                {mode === 'bootstrap'
                  ? 'Cadastro Inicial do Mestre'
                  : mode === 'register'
                    ? 'Registro de Participante'
                    : mode === 'recover'
                      ? 'Recuperação de Acesso'
                      : 'Acesso ao Sistema DGP'}
              </span>
            </div>
            <span className="text-[11px] text-zinc-500">Campanha Única</span>
          </div>

          {hasMaster && (
            <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-900/90 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`min-h-[38px] py-1.5 text-xs font-medium rounded-md transition-colors ${
                  mode === 'login' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`min-h-[38px] py-1.5 text-xs font-medium rounded-md transition-colors ${
                  mode === 'register' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Criar Conta
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('recover');
                  setError(null);
                }}
                className={`min-h-[38px] py-1.5 text-xs font-medium rounded-md transition-colors ${
                  mode === 'recover' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Recuperar
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-lg"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="p-3 text-xs text-emerald-200 bg-emerald-950/50 border border-emerald-500/40 rounded-lg">
              {infoMessage}
            </div>
          )}

          {mode === 'bootstrap' && !hasMaster && (
            <form onSubmit={handleBootstrapMaster} className="space-y-4">
              <div className="p-3 bg-[#D4AF37]/10 border border-[#D4AF37]/30 rounded-lg text-xs text-zinc-200 space-y-1">
                <div className="font-semibold text-[#F5C542] flex items-center gap-1.5">
                  <Crown className="w-4 h-4" aria-hidden="true" />
                  Primeiro Acesso: Reivindicar Conta do Mestre
                </div>
                <p className="text-zinc-300">
                  Nenhuma conta de Mestre foi registrada ainda. Crie a conta principal do Game Master
                  para administrar jogadores, administradores, missões e combates.
                </p>
              </div>
              <div>
                <label htmlFor="bs-user" className="block text-xs text-zinc-400 mb-1">
                  Nome de Usuário (Mestre)
                </label>
                <input
                  id="bs-user"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ex: gamemaster"
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="bs-display" className="block text-xs text-zinc-400 mb-1">
                  Nome de Exibição
                </label>
                <input
                  id="bs-display"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Game Master DGP"
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="bs-email" className="block text-xs text-zinc-400 mb-1">
                  E-mail
                </label>
                <input
                  id="bs-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="mestre@dgp.local"
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="bs-pass" className="block text-xs text-zinc-400 mb-1">
                  Senha do Mestre (mín. 6 caracteres)
                </label>
                <input
                  id="bs-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              {masterPasscodeConfigured && (
                <div>
                  <label htmlFor="bs-env" className="block text-xs text-zinc-400 mb-1">
                    Código do Servidor (DGD_MASTER_PASSCODE)
                  </label>
                  <input
                    id="bs-env"
                    type="password"
                    required
                    value={envPasscode}
                    onChange={(e) => setEnvPasscode(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] transition-colors disabled:opacity-50"
              >
                {busy ? 'Configurando...' : 'Criar Conta de Mestre e Iniciar'}
              </button>
            </form>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-id" className="block text-xs text-zinc-400 mb-1">
                  Usuário ou E-mail
                </label>
                <input
                  id="login-id"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="seu_usuario ou email"
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="login-pass" className="block text-xs text-zinc-400 mb-1">
                  Senha
                </label>
                <input
                  id="login-pass"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                {busy ? 'Verificando...' : 'Entrar no Desire Grand Dungeon'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              {requireApproval && (
                <div className="text-xs text-amber-300 bg-amber-950/40 border border-amber-500/30 p-2.5 rounded-lg">
                  A aprovação manual do Mestre está ativa. Após o cadastro, aguarde liberação.
                </div>
              )}
              <div>
                <label htmlFor="reg-user" className="block text-xs text-zinc-400 mb-1">
                  Nome de Usuário
                </label>
                <input
                  id="reg-user"
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="reg-display" className="block text-xs text-zinc-400 mb-1">
                  Nome de Exibição
                </label>
                <input
                  id="reg-display"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="reg-email" className="block text-xs text-zinc-400 mb-1">
                  E-mail
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="reg-pass" className="block text-xs text-zinc-400 mb-1">
                  Senha (mín. 6 caracteres)
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                {busy ? 'Criando Conta...' : 'Criar Conta de Jogador'}
              </button>
            </form>
          )}

          {mode === 'recover' && (
            <form onSubmit={handleRecover} className="space-y-4">
              <div>
                <label htmlFor="rec-id" className="block text-xs text-zinc-400 mb-1">
                  Usuário ou E-mail
                </label>
                <input
                  id="rec-id"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div>
                <label htmlFor="rec-code" className="block text-xs text-zinc-400 mb-1">
                  Código de Recuperação (ou deixe vazio para solicitar ao Mestre)
                </label>
                <input
                  id="rec-code"
                  type="text"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  placeholder="Ex: A1B2C3D4"
                  className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              {recoveryCode.trim() && (
                <div>
                  <label htmlFor="rec-newpass" className="block text-xs text-zinc-400 mb-1">
                    Nova Senha
                  </label>
                  <input
                    id="rec-newpass"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] py-2.5 bg-[#D4AF37] text-black font-semibold text-sm rounded-lg hover:bg-[#F5C542] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                {recoveryCode.trim() ? 'Redefinir Senha' : 'Solicitar Recuperação ao Mestre'}
              </button>
            </form>
          )}
        </DgpCornerFrame>
      </motion.div>
    </div>
  );
}
