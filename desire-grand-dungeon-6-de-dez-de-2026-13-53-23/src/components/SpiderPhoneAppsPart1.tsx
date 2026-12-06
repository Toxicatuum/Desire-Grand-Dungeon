import React, { useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Lock,
  MessageSquarePlus,
  Pin,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiFetch, fileToBoundedDataUrl, type AppStatePayload } from '../lib/api';
import type {
  Character,
  InventoryCategory,
  Mission,
} from '../rpg/types';
import { AvatarImage, RoleTextLabel } from './DgpVisuals';

/* ================= MENSAGENS ================= */
export function MessagesApp({
  state,
  onReload,
  onSaveIndicator,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
  onSaveIndicator: (s: 'saving' | 'saved' | 'error') => void;
}) {
  const [activeChannelId, setActiveChannelId] = useState<string>(
    state.channels[0]?.id || 'channel-dgp-geral',
  );
  const [text, setText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [asNpcName, setAsNpcName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const activeChannel =
    state.channels.find((c) => c.id === activeChannelId) || state.channels[0];
  const messages = (activeChannel && state.messagesByChannel[activeChannel.id]) || [];
  const otherUsers = state.users.filter((u) => u.id !== state.user.id);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannel || (!text.trim() && !imageUrl.trim())) return;
    setError(null);
    onSaveIndicator('saving');
    try {
      await apiFetch('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          channelId: activeChannel.id,
          content: text.trim(),
          imageUrl: imageUrl.trim() || undefined,
          asCharacterName: asNpcName.trim() || undefined,
        }),
      });
      setText('');
      setImageUrl('');
      onSaveIndicator('saved');
      await onReload();
    } catch (err) {
      onSaveIndicator('error');
      setError((err as Error).message);
    }
  };

  const handleCreatePrivate = async (targetUserId: string) => {
    setError(null);
    try {
      const res = await apiFetch<{ channel: { id: string } }>('/api/chat/channels', {
        method: 'POST',
        body: JSON.stringify({ type: 'private', targetUserId }),
      });
      setShowNewChat(false);
      await onReload();
      setActiveChannelId(res.channel.id);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    try {
      const res = await apiFetch<{ channel: { id: string } }>('/api/chat/channels', {
        method: 'POST',
        body: JSON.stringify({ type: 'group', name: newGroupName.trim() }),
      });
      setNewGroupName('');
      setShowNewChat(false);
      await onReload();
      setActiveChannelId(res.channel.id);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="grid lg:grid-cols-[260px_1fr] gap-4 h-full min-h-[540px]">
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-white">Canais e Contatos</h3>
          <button
            type="button"
            onClick={() => setShowNewChat((v) => !v)}
            aria-label="Nova Conversa"
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-[#F5C542] border border-white/10"
          >
            <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {showNewChat && (
          <div className="p-3 bg-zinc-900 border border-[#D4AF37]/30 rounded-lg space-y-3">
            <form onSubmit={handleCreateGroup} className="space-y-2">
              <div className="text-xs font-medium text-zinc-300">Novo Grupo</div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Nome do grupo"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded text-white"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 text-xs bg-[#D4AF37] text-black font-semibold rounded shrink-0"
                >
                  Criar
                </button>
              </div>
            </form>
            {otherUsers.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-medium text-zinc-300">Chat Privado</div>
                {otherUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleCreatePrivate(u.id)}
                    className="w-full text-left px-2.5 py-1.5 text-xs rounded hover:bg-zinc-800 text-zinc-200 flex items-center justify-between"
                  >
                    <span className="truncate">{u.displayName}</span>
                    <span className="text-[11px] text-zinc-400">{u.status}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1 overflow-y-auto">
          {state.channels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setActiveChannelId(ch.id)}
              className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                activeChannel?.id === ch.id
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-white'
                  : 'bg-zinc-900/40 border-transparent text-zinc-400 hover:text-white hover:bg-zinc-900'
              }`}
            >
              <div className="text-xs font-semibold truncate">{ch.name}</div>
              <div className="text-[11px] text-zinc-500">
                {ch.type === 'group' ? 'Canal em grupo' : 'Mensagem privada'}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-zinc-950 border border-white/10 rounded-xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <div className="font-display font-bold text-sm text-white">
              {activeChannel?.name || 'Mensagens'}
            </div>
            <div className="text-xs text-zinc-400">
              {activeChannel?.type === 'private'
                ? 'Canal privado criptografado do Spider Phone'
                : 'Comunicação em tempo real dos participantes'}
            </div>
          </div>
          {state.user.role === 'mestre' && (
            <select
              aria-label="Enviar como personagem ou NPC"
              value={asNpcName}
              onChange={(e) => setAsNpcName(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-zinc-200"
            >
              <option value="">Falar como Mestre</option>
              <option value="Game Master (DGP)">Game Master (DGP)</option>
              {state.characters
                .filter((c) => c.isNpc)
                .map((c) => (
                  <option key={c.id} value={c.riderName || c.civilName}>
                    NPC: {c.civilName}
                  </option>
                ))}
            </select>
          )}
        </div>

        <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[420px]">
          {messages.length === 0 ? (
            <div className="text-center py-12 text-xs text-zinc-500">
              Nenhuma mensagem neste canal ainda. Inicie a comunicação abaixo.
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.senderUserId === state.user.id;
              return (
                <div
                  key={m.id}
                  className={`flex gap-3 ${mine ? 'flex-row-reverse text-right' : ''}`}
                >
                  <AvatarImage
                    src={m.senderAvatarUrl}
                    alt={m.senderCharacterName}
                    fallbackText={m.senderCharacterName}
                    className="w-9 h-9 rounded-lg"
                  />
                  <div className={`max-w-[78%] space-y-1 ${mine ? 'items-end flex flex-col' : ''}`}>
                    <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                      <span className="font-semibold text-zinc-200">{m.senderCharacterName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div
                      className={`px-3.5 py-2.5 rounded-xl text-sm border ${
                        m.diceRoll
                          ? 'bg-[#D4AF37]/10 border-[#D4AF37]/40 text-zinc-100'
                          : mine
                            ? 'bg-zinc-800 border-white/15 text-white'
                            : 'bg-zinc-900 border-white/10 text-zinc-200'
                      }`}
                    >
                      {m.content && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
                      {m.imageUrl && (
                        <img
                          src={m.imageUrl}
                          alt="Anexo enviado"
                          referrerPolicy="no-referrer"
                          className="mt-2 max-h-56 rounded-lg border border-white/10 object-contain"
                        />
                      )}
                      {m.diceRoll && (
                        <div className="mt-2 pt-2 border-t border-[#D4AF37]/25 font-mono text-xs text-[#F5C542]">
                          Dados [{m.diceRoll.results.join(', ')}] + Mod {m.diceRoll.modifier} = Total{' '}
                          <strong className="text-base">{m.diceRoll.total}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {error && <div className="px-4 py-1.5 text-xs text-red-400">{error}</div>}

        <form onSubmit={handleSend} className="p-3 border-t border-white/10 space-y-2">
          {imageUrl && (
            <div className="flex items-center justify-between text-xs bg-zinc-900 px-3 py-1.5 rounded border border-white/10">
              <span className="truncate text-zinc-300">Imagem anexada pronta para envio</span>
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="text-red-400 hover:underline"
              >
                Remover
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <label
              title="Anexar imagem"
              className="cursor-pointer p-2.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 rounded-lg text-zinc-300 shrink-0"
            >
              <ImageIcon className="w-4 h-4" aria-hidden="true" />
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const url = await fileToBoundedDataUrl(file);
                    setImageUrl(url);
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              />
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escreva uma mensagem no Spider Phone..."
              className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white focus:outline-none focus:border-[#D4AF37]"
            />
            <button
              type="submit"
              aria-label="Enviar mensagem"
              className="px-4 py-2.5 bg-[#D4AF37] hover:bg-[#F5C542] text-black font-semibold text-sm rounded-lg inline-flex items-center gap-1.5 shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Enviar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ================= CONFIGURAÇÕES ================= */
export function SettingsApp({
  state,
  onReload,
  onLogout,
  onSaveIndicator,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
  onLogout: () => void;
  onSaveIndicator: (s: 'saving' | 'saved' | 'error') => void;
}) {
  const [displayName, setDisplayName] = useState(state.user.displayName);
  const [avatarUrl, setAvatarUrl] = useState(state.user.avatarUrl);
  const [status, setStatus] = useState(state.user.status);
  const [wallpaper, setWallpaper] = useState(state.user.preferences.wallpaper);
  const [themeAccent, setThemeAccent] = useState(state.user.preferences.themeAccent);
  const [soundEnabled, setSoundEnabled] = useState(state.user.preferences.soundEnabled);
  const [sfxVolume, setSfxVolume] = useState(state.user.preferences.sfxVolume);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    onSaveIndicator('saving');
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          displayName,
          avatarUrl,
          status,
          preferences: { wallpaper, themeAccent, soundEnabled, sfxVolume },
        }),
      });
      onSaveIndicator('saved');
      setFeedback('Preferências pessoais do Spider Phone atualizadas.');
      await onReload();
    } catch (err) {
      onSaveIndicator('error');
      setError((err as Error).message);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setFeedback('Senha alterada com sucesso.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Configurações da Conta</h2>
          <div className="flex items-center gap-2 text-xs text-zinc-400 mt-1">
            <span>@{state.user.username}</span>
            <span aria-hidden="true">·</span>
            <RoleTextLabel role={state.user.role} />
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-4 py-2 text-xs font-semibold bg-red-950/60 hover:bg-red-900/70 text-red-200 border border-red-500/40 rounded-lg"
        >
          Encerrar Sessão
        </button>
      </div>

      {feedback && (
        <div className="p-3 text-xs text-emerald-200 bg-emerald-950/50 border border-emerald-500/40 rounded-lg">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="grid md:grid-cols-2 gap-6">
        <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4">
          <h3 className="font-display font-bold text-base text-white">Perfil e Presença</h3>
          <div className="flex items-center gap-4">
            <AvatarImage
              src={avatarUrl}
              alt={displayName}
              fallbackText={displayName}
              className="w-16 h-16 rounded-xl"
            />
            <label className="cursor-pointer px-3.5 py-2 text-xs font-medium bg-zinc-800 hover:bg-zinc-700 rounded-lg text-white inline-flex items-center gap-2">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Alterar Avatar
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    setAvatarUrl(await fileToBoundedDataUrl(file));
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              />
            </label>
          </div>
          <div>
            <label htmlFor="cfg-display" className="block text-xs text-zinc-400 mb-1">
              Nome de Exibição
            </label>
            <input
              id="cfg-display"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          </div>
          <div>
            <label htmlFor="cfg-status" className="block text-xs text-zinc-400 mb-1">
              Status de Conexão
            </label>
            <select
              id="cfg-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="online">Online</option>
              <option value="em_missao">Em Missão</option>
              <option value="ausente">Ausente</option>
              <option value="offline">Invisível</option>
            </select>
          </div>
        </div>

        <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4">
          <h3 className="font-display font-bold text-base text-white">Personalização do Spider Phone</h3>
          <div>
            <label htmlFor="cfg-wall" className="block text-xs text-zinc-400 mb-1">
              Papel de Parede Individual
            </label>
            <select
              id="cfg-wall"
              value={wallpaper}
              onChange={(e) => setWallpaper(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="obsidian-grid">Grade DGP Dourada (Padrão)</option>
              <option value="dgp-diagonal">Diagonal Preto & Branco DGP</option>
              <option value="pure-black">Preto Absoluto</option>
              <option value="crimson-arena">Arena Rubra</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-accent" className="block text-xs text-zinc-400 mb-1">
              Acento Visual
            </label>
            <select
              id="cfg-accent"
              value={themeAccent}
              onChange={(e) => setThemeAccent(e.target.value as typeof themeAccent)}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="gold">Ouro DGP</option>
              <option value="crimson">Carmesim Geats</option>
              <option value="emerald">Esmeralda Tycoon</option>
              <option value="pearl">Branco Pérola</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label htmlFor="cfg-sfx" className="text-sm text-zinc-200">
              Sons e Efeitos do Sistema
            </label>
            <input
              id="cfg-sfx"
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#D4AF37]"
            />
          </div>

          <div>
            <label htmlFor="cfg-vol" className="block text-xs text-zinc-400 mb-1">
              Volume de Efeitos ({Math.round(sfxVolume * 100)}%)
            </label>
            <input
              id="cfg-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVolume}
              onChange={(e) => setSfxVolume(Number(e.target.value))}
              className="w-full accent-[#D4AF37]"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-[#D4AF37] hover:bg-[#F5C542] text-black font-semibold text-sm rounded-lg"
          >
            Salvar Preferências
          </button>
        </div>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4 max-w-xl"
      >
        <h3 className="font-display font-bold text-base text-white">Alterar Senha</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="pwd-curr" className="block text-xs text-zinc-400 mb-1">
              Senha Atual
            </label>
            <input
              id="pwd-curr"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          </div>
          <div>
            <label htmlFor="pwd-new" className="block text-xs text-zinc-400 mb-1">
              Nova Senha
            </label>
            <input
              id="pwd-new"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold bg-white text-black rounded-lg hover:bg-zinc-200"
        >
          Atualizar Senha
        </button>
      </form>
    </div>
  );
}

/* ================= DGP MANUAL & AVISOS ================= */
export function DgpManualApp({ state }: { state: AppStatePayload }) {
  const [tab, setTab] = useState<'regras' | 'avisos' | 'buckles'>('regras');
  const [selectedRuleIdx, setSelectedRuleIdx] = useState(0);
  const activeRule = state.rules[selectedRuleIdx] || state.rules[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Sistema DGP</h2>
          <p className="text-xs text-zinc-400">
            Manual oficial de regras, comunicados e catálogo de Raise Buckles
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-zinc-900 rounded-lg border border-white/10">
          <button
            type="button"
            onClick={() => setTab('regras')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'regras' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Regras Oficiais
          </button>
          <button
            type="button"
            onClick={() => setTab('avisos')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'avisos' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Avisos ({state.announcements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('buckles')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'buckles' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Catálogo Buckles
          </button>
        </div>
      </div>

      {tab === 'regras' && (
        <div className="grid md:grid-cols-[240px_1fr] gap-4">
          <div className="space-y-1.5">
            {state.rules.map((r, i) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRuleIdx(i)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs ${
                  selectedRuleIdx === i
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-white font-semibold'
                    : 'bg-zinc-950 border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {r.title}
              </button>
            ))}
          </div>
          {activeRule && (
            <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#F5C542]">{activeRule.title}</h3>
              <p className="text-xs text-zinc-400">{activeRule.summary}</p>
              <div className="border-t border-white/10 pt-3 text-sm text-zinc-200 whitespace-pre-line leading-relaxed">
                {activeRule.content}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'avisos' && (
        <div className="space-y-3">
          {state.announcements.map((a) => (
            <div key={a.id} className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
                  {a.isPinned && <Pin className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />}
                  {a.title}
                </h3>
                <span className="text-xs text-[#D4AF37] font-medium">{a.category}</span>
              </div>
              <p className="text-sm text-zinc-300 whitespace-pre-line">{a.content}</p>
              <div className="text-xs text-zinc-500">
                {a.authorName} · {new Date(a.createdAt).toLocaleDateString('pt-BR')}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'buckles' && (
        <div className="grid sm:grid-cols-2 gap-4">
          {state.buckles.map((b) => (
            <div key={b.id} className="bg-zinc-950 border border-white/10 rounded-xl p-4 flex items-start gap-3.5">
              <div className="w-14 h-14 rounded-lg bg-zinc-900 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                {b.imageUrl ? (
                  <img
                    src={b.imageUrl}
                    alt={b.name}
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <ImageIcon className="w-6 h-6 text-zinc-600" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-base text-white truncate">{b.name}</h3>
                  <span className="text-xs text-[#F5C542] shrink-0">{b.category}</span>
                </div>
                <p className="text-xs text-zinc-300">{b.description}</p>
                <div className="text-xs text-zinc-400">{b.effects}</div>
                <div className="text-[11px] font-mono text-zinc-400 pt-1 border-t border-white/10">
                  Bônus: M+{b.attributeBonuses.mental} F+{b.attributeBonuses.fisico} A+
                  {b.attributeBonuses.agilidade} Fo+{b.attributeBonuses.foco} · Custo {b.peCost} PE
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================= MISSÕES ================= */
export function MissionsApp({
  state,
  myCharacter,
  onReload,
}: {
  state: AppStatePayload;
  myCharacter: Character | null;
  onReload: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<'todas' | 'disponivel' | 'em_andamento' | 'concluida'>('todas');
  const [error, setError] = useState<string | null>(null);

  const visibleMissions = state.missions.filter((m: Mission) => {
    if (filter === 'todas') return true;
    return m.status === filter;
  });

  const handleAccept = async (missionId: string) => {
    setError(null);
    try {
      await apiFetch(`/api/missions/${missionId}/accept`, { method: 'POST' });
      await onReload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Missões do DGP</h2>
          <p className="text-xs text-zinc-400">
            Objetivos oficiais da rodada, prazos e recompensas de pontuação
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-zinc-900 rounded-lg border border-white/10">
          {(['todas', 'disponivel', 'em_andamento', 'concluida'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                filter === f ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {f === 'todas'
                ? 'Todas'
                : f === 'disponivel'
                  ? 'Disponíveis'
                  : f === 'em_andamento'
                    ? 'Em Andamento'
                    : 'Concluídas'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-lg">
          {error}
        </div>
      )}

      {visibleMissions.length === 0 ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Nenhuma missão encontrada nesta categoria.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMissions.map((m) => {
            const accepted =
              myCharacter && m.acceptedByCharacterIds.includes(myCharacter.id);
            return (
              <div
                key={m.id}
                className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#D4AF37] font-medium">
                      {m.type} · Prazo: {m.deadline}
                    </div>
                    <h3 className="font-display text-lg font-bold text-white mt-0.5">{m.title}</h3>
                  </div>
                  <span className="text-xs font-semibold text-zinc-200">
                    {m.status === 'disponivel'
                      ? 'Disponível'
                      : m.status === 'em_andamento'
                        ? 'Em andamento'
                        : m.status === 'concluida'
                          ? 'Concluída'
                          : m.status}
                  </span>
                </div>

                <p className="text-sm text-zinc-300">{m.description}</p>

                {m.objectives.length > 0 && (
                  <ul className="space-y-1 text-xs text-zinc-300 border-t border-white/10 pt-3">
                    {m.objectives.map((obj, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" aria-hidden="true" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                  <div className="text-xs text-[#F5C542]">
                    Recompensa: {m.rewards} (+{m.scoreReward} pts)
                  </div>
                  {myCharacter &&
                    (m.status === 'disponivel' || m.status === 'em_andamento') &&
                    !accepted && (
                      <button
                        type="button"
                        onClick={() => handleAccept(m.id)}
                        className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] hover:bg-[#F5C542] text-black rounded-lg"
                      >
                        Aceitar Missão
                      </button>
                    )}
                  {accepted && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      Participação Confirmada
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================= INVENTÁRIO ================= */
export function InventoryApp({
  state,
  myCharacter,
}: {
  state: AppStatePayload;
  myCharacter: Character | null;
}) {
  const [cat, setCat] = useState<'Todos' | InventoryCategory>('Todos');
  const targetCharId = myCharacter?.id;
  const items = state.inventory.filter(
    (item) => (!targetCharId || item.characterId === targetCharId) && (cat === 'Todos' || item.category === cat),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Inventário do Rider</h2>
          <p className="text-xs text-zinc-400 flex items-center gap-1.5 mt-1">
            <Lock className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
            Itens e Raise Buckles entregues exclusivamente pelo Mestre da campanha
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            'Todos',
            'Raise Buckles',
            'Buckles',
            'Armas',
            'Equipamentos',
            'Itens Especiais',
            'Consumíveis',
            'Outros',
          ] as const
        ).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              cat === c
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-zinc-950 text-zinc-400 border-white/10 hover:text-white'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {!myCharacter ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Nenhum personagem vinculado à sua conta.
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Seu inventário está vazio nesta categoria. Aguarde recompensas e entregas do Mestre.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {items.map((item) => {
            const refBuckle = item.buckleId
              ? state.buckles.find((b) => b.id === item.buckleId)
              : undefined;
            const resolvedImg = item.imageUrl || refBuckle?.imageUrl || '';
            return (
              <div
                key={item.id}
                className="bg-zinc-950 border border-white/10 rounded-xl p-4 flex items-start gap-3.5"
              >
                {resolvedImg ? (
                  <div className="w-14 h-14 rounded-lg bg-zinc-900 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src={resolvedImg}
                      alt={item.name}
                      className="w-full h-full object-contain p-1"
                    />
                  </div>
                ) : (
                  <AvatarImage
                    src=""
                    alt={item.name}
                    fallbackText={item.name}
                    className="w-14 h-14 rounded-lg"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-white truncate">
                      {item.name}
                    </h3>
                    <span className="font-mono text-xs font-bold text-[#F5C542]">
                      x{item.quantity}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400">{item.category}</div>
                  {item.description && <p className="text-xs text-zinc-300">{item.description}</p>}
                  {item.effect && (
                    <div className="text-xs text-[#D4AF37] pt-1">Efeito: {item.effect}</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
