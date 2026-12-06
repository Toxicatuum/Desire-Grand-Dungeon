import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  Edit3,
  Image as ImageIcon,
  KeyRound,
  Mail,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch, uploadImageFile, type AppStatePayload } from '../lib/api';
import type {
  Attributes,
  BuckleCategory,
  BuckleItem,
  Character,
  CharacterCategory,
  InventoryCategory,
  UserRole,
} from '../rpg/types';
import {
  clampTransformationBonus,
  getCharacterCategoryLabel,
  getCharacterStats,
  isRiderCategory,
  resolveCharacterCategory,
} from '../rpg/rules';
import { CharacterCreationWizard } from './CharacterCreationWizard';
import { AvatarImage, RoleTextLabel } from './DgpVisuals';

/* ================= VISÃO GERAL & CONFIGURAÇÕES DA CAMPANHA ================= */
export function MasterOverviewTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [critBonus, setCritBonus] = useState(state.config.critHitBonusDamage);
  const [critMissMode, setCritMissMode] = useState(state.config.critMissMode);
  const [peRec, setPeRec] = useState(state.config.peRecoveryPerTurn);
  const [requireApproval, setRequireApproval] = useState(state.requireApproval);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [inviteTitle, setInviteTitle] = useState(state.specialInvite.title);
  const [inviteSubtitle, setInviteSubtitle] = useState(state.specialInvite.subtitle);
  const [inviteMessage, setInviteMessage] = useState(state.specialInvite.message);
  const [inviteTargetMode, setInviteTargetMode] = useState<'all' | 'selected'>('all');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);

  const riders = state.characters.filter(
    (c) => !c.archived && isRiderCategory(resolveCharacterCategory(c)),
  );
  const activeRiders = riders.filter((c) => c.status === 'ativo').length;
  const eliminatedRiders = riders.filter((c) => c.status === 'eliminado').length;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await apiFetch('/api/master/config', {
      method: 'PATCH',
      body: JSON.stringify({
        critHitBonusDamage: critBonus,
        critMissMode,
        peRecoveryPerTurn: peRec,
        requireApproval,
      }),
    });
    setSavedMsg('Configurações oficiais da mesa atualizadas.');
    await onReload();
  };

  const handleReplayInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteFeedback(null);
    if (inviteTargetMode === 'selected' && selectedUserIds.length === 0) {
      setInviteFeedback('Selecione pelo menos um participante ou escolha enviar para todos.');
      return;
    }
    setInviteBusy(true);
    try {
      const res = await apiFetch<{ specialInvite: { version: number } }>(
        '/api/master/invite-replay',
        {
          method: 'POST',
          body: JSON.stringify({
            title: inviteTitle,
            subtitle: inviteSubtitle,
            message: inviteMessage,
            targetUserIds: inviteTargetMode === 'selected' ? selectedUserIds : [],
          }),
        },
      );
      setInviteFeedback(
        `Convite / Evento Especial (v${res.specialInvite.version}) enviado com sucesso.`,
      );
      await onReload();
    } catch (err) {
      setInviteFeedback((err as Error).message);
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-zinc-950 border border-white/10 rounded-xl p-4">
          <div className="text-xs text-zinc-400">Contas Registradas</div>
          <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
            {state.users.length}
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/10 rounded-xl p-4">
          <div className="text-xs text-zinc-400">Riders Ativos / Eliminados</div>
          <div className="font-mono text-2xl font-bold text-[#F5C542] mt-1 tabular-nums">
            {activeRiders} <span className="text-sm text-red-400">/ {eliminatedRiders} LOSE</span>
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/10 rounded-xl p-4">
          <div className="text-xs text-zinc-400">Missões Ativas</div>
          <div className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">
            {state.missions.filter((m) => m.status !== 'concluida').length}
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/10 rounded-xl p-4">
          <div className="text-xs text-zinc-400">Combate Atual</div>
          <div className="font-mono text-lg font-bold text-white mt-1">
            {state.combat.isActive ? `Rodada ${state.combat.round}` : 'Inativo'}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSaveConfig}
        className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4"
      >
        <h3 className="font-display font-bold text-base text-white">
          Regras Configuráveis da Mesa (Livro Básico)
        </h3>
        {savedMsg && (
          <div className="p-2.5 text-xs text-emerald-200 bg-emerald-950/50 border border-emerald-500/30 rounded-lg">
            {savedMsg}
          </div>
        )}
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="mc-crit" className="block text-xs text-zinc-400 mb-1">
              Bônus de Dano em Acerto Crítico (12)
            </label>
            <input
              id="mc-crit"
              type="number"
              min={0}
              max={20}
              value={critBonus}
              onChange={(e) => setCritBonus(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
            />
          </div>
          <div>
            <label htmlFor="mc-miss" className="block text-xs text-zinc-400 mb-1">
              Regra de Erro Crítico (1)
            </label>
            <select
              id="mc-miss"
              value={critMissMode}
              onChange={(e) => setCritMissMode(e.target.value as typeof critMissMode)}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="zero_damage">Dano Zerado</option>
              <option value="half_damage">Metade do Dano</option>
              <option value="master_choice">Decisão do Mestre</option>
            </select>
          </div>
          <div>
            <label htmlFor="mc-pe" className="block text-xs text-zinc-400 mb-1">
              Recuperação de PE por Turno
            </label>
            <input
              id="mc-pe"
              type="number"
              min={0}
              max={5}
              value={peRec}
              onChange={(e) => setPeRec(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={requireApproval}
            onChange={(e) => setRequireApproval(e.target.checked)}
            className="accent-[#D4AF37]"
          />
          Exigir aprovação manual do Mestre para novos cadastros
        </label>
        <button
          type="submit"
          className="px-5 py-2 text-xs font-semibold bg-[#D4AF37] hover:bg-[#F5C542] text-black rounded-lg whitespace-nowrap"
        >
          Salvar Regras da Mesa
        </button>
      </form>

      <form
        onSubmit={handleReplayInvite}
        className="bg-zinc-950 border border-[#D4AF37]/30 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
              Reapresentar Convite / Evento Especial DGP
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Envia um novo envelope oficial do DGP para todos os participantes ou contas selecionadas
              (versão atual: v{state.specialInvite.version}).
            </p>
          </div>
        </div>

        {inviteFeedback && (
          <div className="p-2.5 text-xs text-[#F5C542] bg-[#D4AF37]/10 border border-[#D4AF37]/40 rounded-lg">
            {inviteFeedback}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="inv-title" className="block text-xs text-zinc-400 mb-1">
              Título do Convite / Evento
            </label>
            <input
              id="inv-title"
              type="text"
              required
              value={inviteTitle}
              onChange={(e) => setInviteTitle(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          </div>
          <div>
            <label htmlFor="inv-sub" className="block text-xs text-zinc-400 mb-1">
              Subtítulo
            </label>
            <input
              id="inv-sub"
              type="text"
              required
              value={inviteSubtitle}
              onChange={(e) => setInviteSubtitle(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          </div>
        </div>

        <div>
          <label htmlFor="inv-msg" className="block text-xs text-zinc-400 mb-1">
            Mensagem Principal da Carta DGP
          </label>
          <textarea
            id="inv-msg"
            rows={2}
            required
            value={inviteMessage}
            onChange={(e) => setInviteMessage(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="invite-target"
                checked={inviteTargetMode === 'all'}
                onChange={() => setInviteTargetMode('all')}
                className="accent-[#D4AF37]"
              />
              Todos os usuários
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="invite-target"
                checked={inviteTargetMode === 'selected'}
                onChange={() => setInviteTargetMode('selected')}
                className="accent-[#D4AF37]"
              />
              Selecionar participantes específicos
            </label>
          </div>

          {inviteTargetMode === 'selected' && (
            <div className="flex flex-wrap gap-2 pt-1">
              {state.users.map((u) => {
                const checked = selectedUserIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer inline-flex items-center gap-2 ${
                      checked
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                        : 'bg-zinc-900 border-white/10 text-zinc-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedUserIds((prev) =>
                          checked ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                        )
                      }
                      className="accent-[#D4AF37]"
                    />
                    <span>{u.displayName}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={inviteBusy}
          className="px-5 py-2 text-xs font-semibold bg-[#D4AF37] hover:bg-[#F5C542] text-black rounded-lg whitespace-nowrap disabled:opacity-50"
        >
          {inviteBusy ? 'Enviando Envelope...' : 'Reapresentar Convite Especial'}
        </button>
      </form>
    </div>
  );
}

/* ================= JOGADORES, ADMINISTRADORES E CONTAS ================= */
export function MasterUsersTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('jogador');
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIssuedCode(null);
    try {
      const res = await apiFetch<{ recoveryCode: string }>('/api/master/users', {
        method: 'POST',
        body: JSON.stringify({ username, displayName, email, password, role }),
      });
      setIssuedCode(`Conta criada! Código de recuperação: ${res.recoveryCode}`);
      setUsername('');
      setDisplayName('');
      setEmail('');
      setPassword('');
      await onReload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleUpdateUser = async (id: string, patch: { role?: UserRole; approved?: boolean }) => {
    await apiFetch(`/api/master/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await onReload();
  };

  const handleIssueTempReset = async (id: string) => {
    const res = await apiFetch<{ tempCode: string; username: string }>(
      `/api/master/users/${id}/reset-code`,
      { method: 'POST' },
    );
    setIssuedCode(`Código temporário emitido para @${res.username}: ${res.tempCode}`);
    await onReload();
  };

  const handleDeleteUser = async (id: string) => {
    await apiFetch(`/api/master/users/${id}`, { method: 'DELETE' });
    await onReload();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateUser}
        className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-4"
      >
        <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
          Cadastrar Jogador ou Administrador
        </h3>
        {error && (
          <div className="p-2.5 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded">
            {error}
          </div>
        )}
        {issuedCode && (
          <div className="p-2.5 text-xs text-[#F5C542] bg-[#D4AF37]/10 border border-[#D4AF37]/40 rounded font-mono">
            {issuedCode}
          </div>
        )}
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            required
            placeholder="Usuário"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="text"
            required
            placeholder="Nome de exibição"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="email"
            required
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Senha inicial"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <select
            aria-label="Função da conta"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          >
            <option value="jogador">Jogador (Desire Driver)</option>
            <option value="admin">Administrador (Vision/Zillion)</option>
            <option value="mestre">Mestre</option>
          </select>
        </div>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg hover:bg-[#F5C542]"
        >
          Criar Conta
        </button>
      </form>

      <div className="bg-zinc-950 border border-white/10 rounded-xl divide-y divide-white/10">
        {state.users.map((u) => (
          <div key={u.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AvatarImage
                src={u.avatarUrl}
                alt={u.displayName}
                fallbackText={u.displayName}
                className="w-10 h-10 rounded-lg"
              />
              <div>
                <div className="text-sm font-semibold text-white">{u.displayName}</div>
                <div className="text-xs text-zinc-400 flex items-center gap-2">
                  <span>@{u.username}</span>
                  {u.email && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{u.email}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <RoleTextLabel role={u.role} />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {u.approved === false && (
                <button
                  type="button"
                  onClick={() => handleUpdateUser(u.id, { approved: true })}
                  className="px-2.5 py-1.5 text-xs bg-emerald-600 text-white rounded-lg inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Aprovar
                </button>
              )}
              <select
                aria-label={`Alterar função de ${u.username}`}
                value={u.role}
                onChange={(e) => handleUpdateUser(u.id, { role: e.target.value as UserRole })}
                className="px-2.5 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
              >
                <option value="jogador">Jogador</option>
                <option value="admin">Administrador</option>
                <option value="mestre">Mestre</option>
              </select>
              <button
                type="button"
                onClick={() => handleIssueTempReset(u.id)}
                className="px-2.5 py-1.5 text-xs bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded-lg text-zinc-200 inline-flex items-center gap-1"
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                Resetar Senha
              </button>
              {u.id !== state.user.id && (
                <button
                  type="button"
                  aria-label={`Remover ${u.username}`}
                  onClick={() => handleDeleteUser(u.id)}
                  className="p-2 text-red-400 hover:bg-red-950/60 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================= DESEJOS SECRETOS (MESTRE) ================= */
export function MasterWishesTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const riders = state.characters.filter((c) => c.wishSubmitted || c.wish);

  const handleSaveNote = async (charId: string) => {
    await apiFetch(`/api/characters/${charId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        wishAdminNotes: notes[charId] ?? '',
      }),
    });
    await onReload();
  };

  return (
    <div className="space-y-4">
      <div className="text-xs text-zinc-400">
        Os desejos originais registrados pelos jogadores são preservados intactos. Você pode
        adicionar anotações privadas do Mestre abaixo de cada Cartão de Desejo.
      </div>
      {riders.length === 0 ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Nenhum Cartão de Desejo enviado ainda.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {riders.map((r) => (
            <div
              key={r.id}
              className="bg-zinc-950 border border-[#D4AF37]/30 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="font-display font-bold text-base text-white">{r.riderName}</div>
                <span className="text-xs text-zinc-400">{r.civilName}</span>
              </div>
              <p className="text-sm text-[#F5C542] italic bg-zinc-900 p-3 rounded-lg border border-white/10">
                “{r.wish}”
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={notes[r.id] ?? r.wishAdminNotes ?? ''}
                  onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                  placeholder="Anotação administrativa do Mestre..."
                  className="flex-1 px-3 py-1.5 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
                />
                <button
                  type="button"
                  onClick={() => handleSaveNote(r.id)}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg"
                >
                  Salvar Nota
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ================= PERSONAGENS, NPCS, SUPPORTERS E STAFF DGP ================= */
export function MasterCharactersTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [viewArchive, setViewArchive] = useState<'active' | 'archived'>('active');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CharacterCategory>('all');
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [editingChar, setEditingChar] = useState<Character | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>(
    'idle',
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeCount = state.characters.filter((c) => !c.archived).length;
  const archivedCount = state.characters.filter((c) => Boolean(c.archived)).length;

  const filteredChars = state.characters.filter((c) => {
    const isArch = Boolean(c.archived);
    if (viewArchive === 'active' && isArch) return false;
    if (viewArchive === 'archived' && !isArch) return false;
    if (categoryFilter !== 'all' && resolveCharacterCategory(c) !== categoryFilter) {
      return false;
    }
    return true;
  });

  const handleQuickPatch = async (char: Character, patch: Record<string, unknown>) => {
    await apiFetch(`/api/characters/${char.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await onReload();
  };

  const handleDuplicate = async (char: Character) => {
    setFeedback(null);
    await apiFetch(`/api/characters/${char.id}/duplicate`, { method: 'POST' });
    setFeedback(`Ficha duplicada: ${char.riderName || char.civilName} (Cópia).`);
    await onReload();
  };

  const handleToggleArchive = async (char: Character) => {
    setFeedback(null);
    const nextArchived = !char.archived;
    await apiFetch(`/api/characters/${char.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ archived: nextArchived }),
    });
    setFeedback(
      nextArchived
        ? `${char.riderName || char.civilName} arquivado(a).`
        : `${char.riderName || char.civilName} reativado(a).`,
    );
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="bg-zinc-950 border border-white/10 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-display font-bold text-base text-white">
            Riders, NPCs, Supporters, Staff DGP & Ameaças
          </h3>
          <p className="text-xs text-zinc-400">
            Crie, edite, duplique ou arquive qualquer participante ou entidade usando o Criador
            Unificado do DGP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingChar(null);
            setAutoSaveStatus('idle');
            setCreatorOpen((open) => (editingChar ? true : !open));
          }}
          className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] hover:bg-[#F5C542] text-black rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Criar Novo Personagem / NPC
        </button>
      </div>

      {feedback && (
        <div className="p-3 text-xs text-[#F5C542] bg-[#D4AF37]/10 border border-[#D4AF37]/40 rounded-lg">
          {feedback}
        </div>
      )}

      {creatorOpen && (
        <div className="bg-zinc-950 border border-[#D4AF37]/35 rounded-xl p-4 sm:p-5 space-y-3">
          {editingChar && autoSaveStatus !== 'idle' && (
            <div className="text-[11px] text-zinc-400 font-mono">
              Auto-save:{' '}
              {autoSaveStatus === 'saving'
                ? 'Salvando...'
                : autoSaveStatus === 'error'
                  ? 'Erro ao salvar'
                  : 'Salvo'}
            </div>
          )}
          <CharacterCreationWizard
            key={editingChar?.id || 'master-new'}
            mode="master"
            embedded
            userRole={state.user.role}
            userDisplayName={state.user.displayName}
            existingCharacter={editingChar}
            availableCharacters={state.characters}
            availableBuckles={state.buckles}
            onAutoSaveStatus={setAutoSaveStatus}
            onCharacterReady={async (saved) => {
              setCreatorOpen(false);
              setEditingChar(null);
              setFeedback(`Ficha salva: ${saved.riderName || saved.civilName}.`);
              await onReload();
            }}
            onCancel={() => {
              setCreatorOpen(false);
              setEditingChar(null);
              void onReload();
            }}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewArchive('active')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap ${
              viewArchive === 'active'
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-zinc-950 text-zinc-300 border-white/15 hover:text-white'
            }`}
          >
            Ativos ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setViewArchive('archived')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap ${
              viewArchive === 'archived'
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-zinc-950 text-zinc-300 border-white/15 hover:text-white'
            }`}
          >
            Arquivados ({archivedCount})
          </button>
        </div>

        <select
          aria-label="Filtrar personagens por categoria"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | CharacterCategory)}
          className="px-3 py-1.5 text-xs bg-zinc-950 border border-white/15 rounded-lg text-white"
        >
          <option value="all">Todas as Categorias</option>
          <option value="jogador">Rider Jogador</option>
          <option value="rider_npc">Rider NPC</option>
          <option value="supporter">Supporter</option>
          <option value="admin_dgp">Administrador do DGP</option>
          <option value="npc_comum">NPC Comum</option>
          <option value="jyamato">Jyamato</option>
          <option value="inimigo">Inimigo</option>
          <option value="personalizado">Personalizado</option>
        </select>
      </div>

      {filteredChars.length === 0 ? (
        <div className="p-8 text-center text-sm text-zinc-400 bg-zinc-950 border border-white/10 rounded-xl">
          Nenhum personagem encontrado nesta visualização.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredChars.map((c) => {
            const stats = getCharacterStats(c);
            const catLabel = getCharacterCategoryLabel(
              resolveCharacterCategory(c),
              c.customCategoryLabel,
            );
            return (
              <div
                key={c.id}
                className="bg-zinc-950 border border-white/10 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarImage
                      src={c.riderAvatarUrl || c.civilAvatarUrl}
                      alt={c.riderName || c.civilName}
                      fallbackText={c.riderName || c.civilName}
                      accentColor={c.riderColor}
                      className="w-11 h-11 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-base text-white truncate">
                        {c.riderName || c.civilName}
                      </div>
                      <div className="text-xs text-zinc-400 truncate">
                        {c.civilName} · {catLabel} · {c.driver}
                      </div>
                      {c.dgpRoleOrTitle && (
                        <div className="text-[11px] text-[#F5C542] truncate">
                          {c.dgpRoleOrTitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <select
                    aria-label={`Status de ${c.riderName || c.civilName}`}
                    value={c.status}
                    onChange={(e) => handleQuickPatch(c, { status: e.target.value })}
                    className="px-2.5 py-1 text-xs bg-zinc-900 border border-white/15 rounded text-white shrink-0"
                  >
                    <option value="ativo">Ativo</option>
                    <option value="eliminado">LOSE (Eliminado)</option>
                    <option value="inativo">Inativo</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-300 bg-zinc-900/70 px-3 py-1.5 rounded-lg border border-white/5">
                  <span>
                    PV <strong className="text-red-400">{c.pvCurrent}/{stats.pvMax}</strong>
                  </span>
                  <span>
                    PE <strong className="text-[#F5C542]">{c.peCurrent}/{stats.peMax}</strong>
                  </span>
                  <span>
                    DEF <strong className="text-white">{stats.defense}</strong>
                  </span>
                  <span>
                    AGI <strong className="text-white">{stats.effectiveAttributes.agilidade}</strong>
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-400">Pts DGP:</span>
                    <span className="font-mono font-bold text-[#F5C542]">{c.score}</span>
                    <button
                      type="button"
                      onClick={() => handleQuickPatch(c, { score: c.score + 50 })}
                      className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 rounded text-white font-mono"
                    >
                      +50
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickPatch(c, { score: Math.max(0, c.score - 50) })}
                      className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 rounded text-white font-mono"
                    >
                      -50
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingChar(c);
                        setAutoSaveStatus('idle');
                        setCreatorOpen(true);
                      }}
                      className="px-2.5 py-1 text-[11px] bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Edit3 className="w-3 h-3" aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(c)}
                      className="px-2.5 py-1 text-[11px] bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      Duplicar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(c)}
                      className="px-2.5 py-1 text-[11px] bg-zinc-900 hover:bg-zinc-800 border border-white/15 rounded text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      {c.archived ? (
                        <>
                          <ArchiveRestore className="w-3 h-3" aria-hidden="true" />
                          Reativar
                        </>
                      ) : (
                        <>
                          <Archive className="w-3 h-3" aria-hidden="true" />
                          Arquivar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/characters/${c.id}`, { method: 'DELETE' });
                        if (editingChar?.id === c.id) {
                          setCreatorOpen(false);
                          setEditingChar(null);
                        }
                        await onReload();
                      }}
                      className="px-2 py-1 text-[11px] text-red-400 hover:underline whitespace-nowrap"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================= CRIADOR DE BUCKLES E ENTREGAS DE INVENTÁRIO ================= */
export function MasterBucklesInventoryTab({
  state,
  onReload,
}: {
  state: AppStatePayload;
  onReload: () => Promise<void>;
}) {
  const [editingBuckleId, setEditingBuckleId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<BuckleCategory>('Large Buckle');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [effects, setEffects] = useState('');
  const [bonuses, setBonuses] = useState<Attributes>({ mental: 0, fisico: 1, agilidade: 1, foco: 0 });
  const [peCost, setPeCost] = useState(1);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savingBuckle, setSavingBuckle] = useState(false);
  const [buckleFeedback, setBuckleFeedback] = useState<string | null>(null);

  // Inventory gift form
  const [targetCharId, setTargetCharId] = useState(state.characters[0]?.id || '');
  const [itemName, setItemName] = useState('');
  const [itemCat, setItemCat] = useState<InventoryCategory>('Raise Buckles');
  const [itemQty, setItemQty] = useState(1);
  const [itemEffect, setItemEffect] = useState('');
  const [selectedBuckleId, setSelectedBuckleId] = useState('');

  const resetBuckleForm = () => {
    setEditingBuckleId(null);
    setName('');
    setCategory('Large Buckle');
    setImageUrl('');
    setDescription('');
    setEffects('');
    setBonuses({ mental: 0, fisico: 1, agilidade: 1, foco: 0 });
    setPeCost(1);
    setUploadError(null);
  };

  const handleStartEditBuckle = (b: BuckleItem) => {
    setEditingBuckleId(b.id);
    setName(b.name);
    setCategory(b.category);
    setImageUrl(b.imageUrl || '');
    setDescription(b.description || '');
    setEffects(b.effects || '');
    setBonuses({ ...b.attributeBonuses });
    setPeCost(b.peCost ?? 1);
    setUploadError(null);
    setBuckleFeedback(null);
  };

  const handleBuckleImageSelect = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setUploadingImage(true);
    try {
      const url = await uploadImageFile(file);
      setImageUrl(url);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmitBuckle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingBuckle(true);
    setUploadError(null);
    setBuckleFeedback(null);
    try {
      const payload = {
        name: name.trim(),
        category,
        imageUrl: imageUrl.trim(),
        description,
        effects,
        attributeBonuses: bonuses,
        peCost,
      };
      if (editingBuckleId) {
        await apiFetch(`/api/master/buckles/${editingBuckleId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setBuckleFeedback('Buckle atualizado no catálogo e nos inventários vinculados.');
      } else {
        await apiFetch('/api/master/buckles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setBuckleFeedback('Buckle adicionado ao catálogo DGP.');
      }
      resetBuckleForm();
      await onReload();
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setSavingBuckle(false);
    }
  };

  const handleDuplicateBuckle = async (b: BuckleItem) => {
    await apiFetch('/api/master/buckles', {
      method: 'POST',
      body: JSON.stringify({
        ...b,
        id: undefined,
        imageUrl: b.imageUrl || '',
        name: `${b.name} (Cópia)`,
      }),
    });
    await onReload();
  };

  const selectedRefBuckle = state.buckles.find((b) => b.id === selectedBuckleId);

  const handleGiveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetCharId) return;
    const refBuckle = state.buckles.find((b) => b.id === selectedBuckleId);
    await apiFetch('/api/master/inventory', {
      method: 'POST',
      body: JSON.stringify({
        characterId: targetCharId,
        name: refBuckle ? refBuckle.name : itemName.trim(),
        category: itemCat,
        quantity: itemQty,
        imageUrl: refBuckle ? refBuckle.imageUrl || '' : '',
        description: refBuckle ? refBuckle.description : '',
        effect: refBuckle ? refBuckle.effects : itemEffect,
        buckleId: refBuckle?.id,
      }),
    });
    setItemName('');
    setItemEffect('');
    setSelectedBuckleId('');
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSubmitBuckle}
          className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-white flex items-center gap-2">
              {editingBuckleId ? (
                <Pencil className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4 text-[#F5C542]" aria-hidden="true" />
              )}
              {editingBuckleId ? 'Editar Buckle / Raise Buckle' : 'Criador de Buckles / Raise Buckles'}
            </h3>
            {editingBuckleId && (
              <button
                type="button"
                onClick={resetBuckleForm}
                className="px-2.5 py-1 text-[11px] bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-zinc-300 rounded-md inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                Cancelar Edição
              </button>
            )}
          </div>

          {buckleFeedback && (
            <div className="p-2.5 text-xs text-emerald-200 bg-emerald-950/50 border border-emerald-500/40 rounded-lg">
              {buckleFeedback}
            </div>
          )}
          {uploadError && (
            <div className="p-2.5 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-lg">
              {uploadError}
            </div>
          )}

          {/* Imagem personalizada do Buckle */}
          <div className="p-3 bg-zinc-900/70 border border-white/10 rounded-xl flex flex-wrap items-center gap-3.5">
            <div className="w-20 h-20 rounded-xl bg-zinc-950 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={name || 'Pré-visualização do Buckle'}
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <ImageIcon className="w-7 h-7 text-zinc-600" aria-hidden="true" />
              )}
            </div>
            <div className="flex-1 min-w-[180px] space-y-2">
              <div className="text-xs font-semibold text-zinc-200">
                Imagem do Buckle / Raise Buckle
              </div>
              <div className="text-[11px] text-zinc-400">
                PNG, JPG, WEBP ou GIF · Máx. 5 MB · Armazenamento persistente
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-white rounded-lg inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#F5C542]" aria-hidden="true" />
                  {uploadingImage ? 'Enviando...' : imageUrl ? 'Substituir' : 'Enviar Imagem'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={uploadingImage}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleBuckleImageSelect(file);
                    }}
                  />
                </label>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl('')}
                    className="px-2.5 py-1.5 text-xs text-red-300 hover:text-red-200 bg-red-950/40 border border-red-500/30 rounded-lg inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Remover
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              aria-label="Nome do Buckle"
              placeholder="Nome do Buckle (ex: Ninja Raise Buckle)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
            <select
              aria-label="Categoria do Buckle"
              value={category}
              onChange={(e) => setCategory(e.target.value as BuckleCategory)}
              className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="Large Buckle">Large Buckle</option>
              <option value="Small Buckle">Small Buckle</option>
              <option value="Especial">Especial</option>
              <option value="Personalizado">Personalizado</option>
            </select>
          </div>
          <input
            type="text"
            aria-label="Descrição do Buckle"
            placeholder="Descrição"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <input
            type="text"
            aria-label="Efeitos e técnicas desbloqueadas"
            placeholder="Efeitos e técnicas desbloqueadas"
            value={effects}
            onChange={(e) => setEffects(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          />
          <div className="grid grid-cols-5 gap-2">
            {(['mental', 'fisico', 'agilidade', 'foco'] as const).map((k) => (
              <div key={k}>
                <label className="block text-[10px] text-zinc-400 capitalize mb-1">{k}</label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={bonuses[k]}
                  onChange={(e) =>
                    setBonuses((p) => ({
                      ...p,
                      [k]: clampTransformationBonus(Number(e.target.value)),
                    }))
                  }
                  className="w-full px-2 py-1 text-xs bg-zinc-900 border border-white/15 rounded text-white font-mono"
                />
              </div>
            ))}
            <div>
              <label className="block text-[10px] text-zinc-400 mb-1">Custo PE</label>
              <input
                type="number"
                min={0}
                max={10}
                value={peCost}
                onChange={(e) => setPeCost(Number(e.target.value))}
                className="w-full px-2 py-1 text-xs bg-zinc-900 border border-white/15 rounded text-white font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingBuckle || uploadingImage}
            className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-black rounded-lg hover:bg-[#F5C542] disabled:opacity-50"
          >
            {savingBuckle
              ? 'Salvando...'
              : editingBuckleId
                ? 'Salvar Alterações no Buckle'
                : 'Salvar Buckle no Catálogo'}
          </button>
        </form>

        <form
          onSubmit={handleGiveItem}
          className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3"
        >
          <h3 className="font-display font-bold text-base text-white">
            Entregar Item ou Buckle a Participante
          </h3>
          <select
            aria-label="Personagem destinatário"
            value={targetCharId}
            onChange={(e) => setTargetCharId(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          >
            {state.characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.riderName} ({c.civilName})
              </option>
            ))}
          </select>
          <select
            aria-label="Escolher Buckle existente opcional"
            value={selectedBuckleId}
            onChange={(e) => setSelectedBuckleId(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
          >
            <option value="">-- Item personalizado ou escolha um Buckle do catálogo --</option>
            {state.buckles.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.category})
              </option>
            ))}
          </select>
          {selectedRefBuckle && (
            <div className="p-2.5 bg-zinc-900/70 border border-[#D4AF37]/30 rounded-lg flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg bg-zinc-950 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                {selectedRefBuckle.imageUrl ? (
                  <img
                    src={selectedRefBuckle.imageUrl}
                    alt={selectedRefBuckle.name}
                    className="w-full h-full object-contain p-0.5"
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-zinc-600" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">
                  {selectedRefBuckle.name}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {selectedRefBuckle.effects || selectedRefBuckle.category}
                </div>
              </div>
            </div>
          )}
          {!selectedBuckleId && (
            <input
              type="text"
              required
              placeholder="Nome do item personalizado"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <select
              aria-label="Categoria no inventário"
              value={itemCat}
              onChange={(e) => setItemCat(e.target.value as InventoryCategory)}
              className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            >
              <option value="Raise Buckles">Raise Buckles</option>
              <option value="Buckles">Buckles</option>
              <option value="Armas">Armas</option>
              <option value="Equipamentos">Equipamentos</option>
              <option value="Itens Especiais">Itens Especiais</option>
              <option value="Consumíveis">Consumíveis</option>
              <option value="Outros">Outros</option>
            </select>
            <input
              type="number"
              min={1}
              value={itemQty}
              onChange={(e) => setItemQty(Number(e.target.value))}
              className="px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white font-mono"
            />
          </div>
          {!selectedBuckleId && (
            <input
              type="text"
              placeholder="Efeito mecânico / narrativo"
              value={itemEffect}
              onChange={(e) => setItemEffect(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-zinc-900 border border-white/15 rounded-lg text-white"
            />
          )}
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold bg-white text-black rounded-lg hover:bg-zinc-200"
          >
            Entregar no Inventário
          </button>
        </form>
      </div>

      <div className="bg-zinc-950 border border-white/10 rounded-xl p-5 space-y-3">
        <h3 className="font-display font-bold text-sm text-white">Catálogo de Buckles ({state.buckles.length})</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {state.buckles.map((b) => (
            <div
              key={b.id}
              className={`p-3 bg-zinc-900 border rounded-lg space-y-2 ${
                editingBuckleId === b.id ? 'border-[#D4AF37]' : 'border-white/10'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-lg bg-zinc-950 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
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
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{b.name}</span>
                  </div>
                  <span className="text-[11px] text-[#F5C542] block">{b.category}</span>
                  <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">{b.effects}</p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-1 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => handleStartEditBuckle(b)}
                  className="text-[11px] text-[#F5C542] hover:underline inline-flex items-center gap-1"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicateBuckle(b)}
                  className="text-[11px] text-zinc-300 hover:text-white inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" aria-hidden="true" />
                  Duplicar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/master/buckles/${b.id}`, { method: 'DELETE' });
                    if (editingBuckleId === b.id) resetBuckleForm();
                    await onReload();
                  }}
                  className="text-[11px] text-red-400 hover:underline"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
