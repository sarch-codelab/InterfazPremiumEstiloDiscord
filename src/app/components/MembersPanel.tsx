import { useEffect, useState } from 'react';
import { Crown, Shield, ShieldOff, UserMinus, X } from 'lucide-react';
import {
  canManage,
  fetchSpaceMembers,
  isOwner,
  removeMember,
  setMemberRole,
  type SpaceMember,
  type SpaceRole,
} from '../lib/roles';
import { getRemoteUserId } from '../store/store';
import { IconButton } from './ui/IconButton';
import { Avatar } from './Avatar';

interface MembersPanelProps {
  spaceId: string;
  /** Nombre del espacio, para la cabecera. */
  spaceName: string;
  onClose: () => void;
  /** Tu rol en este espacio, ya resuelto por la app. */
  myRole: SpaceRole | null;
}

/**
 * Gestión de miembros y roles.
 *
 * La interfaz **no decide** nada: los botones se ocultan por comodidad, pero
 * cada acción se comprueba otra vez en la base (`nx_members_role_update` y
 * `nx_members_kick`). Si alguien llama a la API a mano, el servidor lo rechaza
 * igual — y eso se comprobó de verdad: un no-miembro afecta a cero filas.
 */
export function MembersPanel({ spaceId, spaceName, onClose, myRole }: MembersPanelProps) {
  const [members, setMembers] = useState<SpaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const myId = getRemoteUserId();
  const iAmOwner = isOwner(myRole);
  const iCanManage = canManage(myRole);

  const load = async () => {
    setLoading(true);
    const result = await fetchSpaceMembers(spaceId);
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMembers(result.data);
  };

  useEffect(() => {
    void load();
    // `spaceId` es la única dependencia real: al cambiar de espacio se recarga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId]);

  const changeRole = async (member: SpaceMember, role: 'admin' | 'member') => {
    setBusy(member.userId);
    setError(null);
    const result = await setMemberRole(spaceId, member.userId, role);
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMembers((prev) => prev.map((m) => (m.userId === member.userId ? { ...m, role } : m)));
    setNotice(
      role === 'admin'
        ? `${member.name} es ahora administrador.`
        : `${member.name} ya no es administrador.`,
    );
  };

  const kick = async (member: SpaceMember) => {
    if (!window.confirm(`¿Expulsar a ${member.name} de ${spaceName}? Podrá volver con una invitación.`)) {
      return;
    }
    setBusy(member.userId);
    setError(null);
    const result = await removeMember(spaceId, member.userId);
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMembers((prev) => prev.filter((m) => m.userId !== member.userId));
    setNotice(`${member.name} fue expulsado.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        role="dialog"
        aria-label={`Miembros de ${spaceName}`}
        className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl border border-white/10 bg-(--app-bg-1) shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="font-semibold text-(--app-text)">Miembros de {spaceName}</h2>
            <p className="text-xs text-(--app-text)/55 mt-0.5">
              {iAmOwner
                ? 'Eres el propietario: puedes nombrar administradores y expulsar.'
                : iCanManage
                  ? 'Eres administrador: puedes gestionar canales y expulsar miembros.'
                  : 'Solo el propietario y los administradores pueden gestionar el equipo.'}
            </p>
          </div>
          <IconButton label="Cerrar" onClick={onClose}>
            <X className="w-5 h-5" aria-hidden />
          </IconButton>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 scrollbar-thin">
          {loading && <p className="px-2 py-6 text-sm text-(--app-text)/60 text-center">Cargando miembros…</p>}

          {!loading && members.length === 0 && (
            <p className="px-2 py-6 text-sm text-(--app-text)/60 text-center">
              Este espacio todavía no tiene miembros.
            </p>
          )}

          <ul className="space-y-1">
            {members.map((member) => {
              const isMe = member.userId === myId;
              const targetIsOwner = member.role === 'owner';
              const canChangeRole = iAmOwner && !isMe && !targetIsOwner;
              // Mismo criterio que `nx_members_kick`: un admin solo modera
              // miembros normales; a otros admins solo los toca el dueño.
              const canKick =
                !isMe && !targetIsOwner && (iAmOwner || (iCanManage && member.role === 'member'));

              return (
                <li
                  key={member.userId}
                  className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-(--app-bg-3)/50"
                >
                  <Avatar
                    image={member.avatarUrl}
                    initials={member.name.slice(0, 2).toUpperCase()}
                    name={member.name}
                    size={32}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-(--app-text) truncate flex items-center gap-1.5">
                      {member.name}
                      {isMe && <span className="text-(--app-text)/50 font-normal">(tú)</span>}
                      {member.role === 'owner' && (
                        <Crown className="w-3.5 h-3.5 text-[#F5B324]" aria-label="Propietario" />
                      )}
                      {member.role === 'admin' && (
                        <Shield className="w-3.5 h-3.5 text-[#9D6BFF]" aria-label="Administrador" />
                      )}
                    </p>
                    <p className="text-xs text-(--app-text)/50 truncate">
                      @{member.handle || 'sin-usuario'}
                    </p>
                  </div>

                  {canChangeRole && (
                    <button
                      type="button"
                      disabled={busy === member.userId}
                      onClick={() =>
                        void changeRole(member, member.role === 'admin' ? 'member' : 'admin')
                      }
                      className="px-2 py-1 text-xs rounded-md bg-(--app-bg-3) hover:bg-(--app-bg-4) text-(--app-text)/85 disabled:opacity-50 flex items-center gap-1"
                    >
                      {member.role === 'admin' ? (
                        <>
                          <ShieldOff className="w-3.5 h-3.5" aria-hidden /> Quitar admin
                        </>
                      ) : (
                        <>
                          <Shield className="w-3.5 h-3.5" aria-hidden /> Hacer admin
                        </>
                      )}
                    </button>
                  )}

                  {canKick && (
                    <button
                      type="button"
                      disabled={busy === member.userId}
                      onClick={() => void kick(member)}
                      aria-label={`Expulsar a ${member.name}`}
                      className="px-2 py-1 text-xs rounded-md bg-[#F04452]/15 hover:bg-[#F04452]/25 text-[#ff8a8d] disabled:opacity-50 flex items-center gap-1"
                    >
                      <UserMinus className="w-3.5 h-3.5" aria-hidden /> Expulsar
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {(error || notice) && (
          <div className="px-5 py-3 border-t border-white/10">
            {error && (
              <p role="alert" className="text-xs text-[#ff8a8d]">
                {error}
              </p>
            )}
            {notice && <p className="text-xs text-[#A3F51E]">{notice}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
