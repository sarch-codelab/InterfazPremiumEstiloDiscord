import { useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, Trash2, UserPlus } from 'lucide-react';
import type { Server } from '../types';
import { actions } from '../store/store';
import { createInvite, fetchInvites, revokeInvite, updateSpaceDescription } from '../lib/backend';
import { getAccount } from '../lib/sync';
import { ROLE_LABEL, type SpaceRole } from '../lib/roles';
import { OWN_USER_ID } from '../store/seed';
import { Modal } from './ui/Modal';

interface ServerSettingsProps {
  open: boolean;
  onClose: () => void;
  server: Server;
  myRole?: SpaceRole | null;
  /** Abre la lista de miembros y roles (expulsar, ascender). */
  onOpenMembers?: () => void;
  /** Abre directamente la pestaña de invitaciones (clic derecho → invitar). */
  initialTab?: Tab;
}

type Tab = 'resumen' | 'invitaciones';

interface InviteRow {
  code: string;
  uses: number;
  maxUses: number | null;
  expiresAt: number | null;
}

/**
 * Ajustes **del servidor**, no de la cuenta.
 *
 * El engranaje de la cabecera del espacio abría el panel del perfil personal
 * («Mi Cuenta»: tu foto, tu banner) y ahí no hay nada que ver sobre el grupo.
 * Desde aquí se hacen las tres cosas que se necesitan de un espacio: saber
 * quién manda, invitar gente y borrar invitaciones viejas.
 *
 * La descripción se edita solo si el rol lo permite, pero quien decide es la
 * base: `nx_spaces_write` exige `nx_can_manage` y aquí solo se ocultan botones
 * que iban a fallar.
 */
export function ServerSettings({
  open,
  onClose,
  server,
  myRole,
  onOpenMembers,
  initialTab = 'resumen',
}: ServerSettingsProps) {
  const [tab, setTab] = useState<Tab>('resumen');
  const [name, setName] = useState(server.name);
  const [savingName, setSavingName] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [description, setDescription] = useState(server.description ?? '');
  const [savingDescription, setSavingDescription] = useState(false);
  const [descriptionSaved, setDescriptionSaved] = useState(false);
  const [invites, setInvites] = useState<InviteRow[] | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [lastInvite, setLastInvite] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remote = server.isRemote === true;
  const canManage = myRole === 'owner' || myRole === 'admin';
  /** En modo local los canales son tuyos; en remoto manda el rol. */
  const editable = !remote || canManage;

  // Al abrir, se recargan los datos del espacio abierto (no los del anterior).
  useEffect(() => {
    if (!open) return;
    setName(server.name);
    setDescription(server.description ?? '');
    setError(null);
    setNameSaved(false);
    setDescriptionSaved(false);
    setLastInvite(null);
    setInvites(null);
    setTab(initialTab);
  }, [open, server.id, server.name, server.description, initialTab]);

  useEffect(() => {
    if (!open || tab !== 'invitaciones' || !remote || invites !== null) return;
    void fetchInvites(server.id).then((result) => {
      if (result.ok) {
        setInvites(
          result.data.map((i) => ({
            code: i.code,
            uses: i.uses,
            maxUses: i.maxUses,
            expiresAt: i.expiresAt,
          })),
        );
      } else {
        setError(`No se pudieron leer las invitaciones: ${result.error}`);
        setInvites([]);
      }
    });
  }, [open, tab, remote, server.id, invites]);

  /**
   * Guarda el nombre del servidor.
   *
   * Solo aparece para quien puede administrar. La base es la que decide
   * (`nx_spaces_write` exige ser dueño), así que si falla se revierte y se
   * explica: un cambio que se ve en pantalla pero no se guardó es peor que uno
   * que falla a la vista.
   */
  const saveName = async () => {
    setError(null);
    setSavingName(true);
    try {
      const okName = await actions.renameServer(server.id, name);
      if (!okName) {
        setName(server.name);
        setError(
          remote
            ? 'No se pudo cambiar el nombre: solo el dueño y los administradores pueden.'
            : 'El nombre necesita al menos 2 letras.',
        );
        return;
      }
      setNameSaved(true);
      window.setTimeout(() => setNameSaved(false), 2000);
    } finally {
      setSavingName(false);
    }
  };

  const inviteUrl = (code: string) =>
    `${window.location.origin}${window.location.pathname}#/join/${code}`;

  const create = async () => {
    setError(null);
    setInviteBusy(true);
    try {
      const account = getAccount();
      const result = await createInvite({
        spaceId: server.id,
        createdBy: account?.id ?? OWN_USER_ID,
        maxUses: 10,
        expiresInHours: 24 * 7,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setLastInvite(inviteUrl(result.data.code));
      setInvites((prev) => [
        { code: result.data.code, uses: 0, maxUses: 10, expiresAt: Date.now() + 7 * 86_400_000 },
        ...(prev ?? []),
      ]);
      void navigator.clipboard?.writeText(inviteUrl(result.data.code)).catch(() => undefined);
    } finally {
      setInviteBusy(false);
    }
  };

  const revoke = async (code: string) => {
    const result = await revokeInvite(code);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setInvites((prev) => (prev ?? []).filter((i) => i.code !== code));
  };

  const saveDescription = async () => {
    setError(null);
    if (!remote) {
      actions.setServerDescription?.(server.id, description.trim());
      setDescriptionSaved(true);
      return;
    }
    setSavingDescription(true);
    try {
      const result = await updateSpaceDescription(server.id, description);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      actions.setServerDescription?.(server.id, description.trim());
      setDescriptionSaved(true);
      window.setTimeout(() => setDescriptionSaved(false), 2000);
    } finally {
      setSavingDescription(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Ajustes de ${server.name}`} maxWidth="max-w-xl">
      <div className="flex gap-1 mb-4 border-b border-white/10 pb-2">
        {(
          [
            ['resumen', 'Resumen'],
            ['invitaciones', 'Invitaciones'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={tab === id ? 'page' : undefined}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === id
                ? 'bg-(--app-bg-3) text-(--app-text)'
                : 'text-(--app-text)/60 hover:text-(--app-text)'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="mb-3 text-xs text-[#F04452] bg-[#F04452]/10 border border-[#F04452]/30 rounded-md px-2.5 py-2"
        >
          {error}
        </p>
      )}

      {tab === 'resumen' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-lg font-bold text-white flex-shrink-0"
              style={{ background: server.accent }}
              aria-hidden
            >
              {server.icon}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-sm text-(--app-text) truncate">{server.name}</p>
              <p className="text-xs text-(--app-text)/55">
                Tu rol: {myRole ? ROLE_LABEL[myRole] : 'sin rol'}
                {remote ? '' : ' · espacio local'}
              </p>
            </div>
          </div>

          {/* Nombre del servidor. No había forma de cambiarlo en ningún sitio. */}
          <div>
            <label className="block" htmlFor="server-name">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1.5">
                Nombre del servidor
              </span>
              <div className="flex gap-2">
                <input
                  id="server-name"
                  type="text"
                  value={name}
                  maxLength={40}
                  disabled={!editable || savingName}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void saveName();
                    }
                  }}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) focus:outline-none focus:border-[#7C3AED]/60 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => void saveName()}
                  disabled={!editable || savingName || name.trim() === server.name || name.trim().length < 2}
                  aria-label="Guardar el nombre del servidor"
                  className="px-3 py-2 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center gap-1.5"
                >
                  {savingName ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />
                  ) : nameSaved ? (
                    <Check className="w-3.5 h-3.5" aria-hidden />
                  ) : null}
                  {nameSaved ? 'Guardado' : 'Guardar'}
                </button>
              </div>
            </label>
            {!editable && (
              <p className="mt-1.5 text-[11px] text-(--app-text)/45">
                Solo el dueño y los administradores pueden cambiar el nombre.
              </p>
            )}
          </div>

          <label className="block">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1.5">
              Descripción
            </span>
            <textarea
              value={description}
              onChange={(e) => {
                setDescription(e.target.value.slice(0, 300));
                setDescriptionSaved(false);
              }}
              rows={3}
              maxLength={300}
              disabled={!editable}
              placeholder="¿De qué va el espacio? Es lo que se lee al abrir una invitación."
              className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/35 focus:outline-none focus:border-[#7C3AED]/60 resize-none disabled:opacity-50"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-(--app-text)/40 tabular-nums">
              {description.length}/300
            </span>
            <div className="flex items-center gap-2">
              {descriptionSaved && (
                <span role="status" className="text-xs text-[#A3F51E] flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" aria-hidden /> Guardado
                </span>
              )}
              <button
                type="button"
                onClick={() => void saveDescription()}
                disabled={!editable || savingDescription}
                className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6B2ED6] text-white text-sm font-semibold disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                {savingDescription ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenMembers?.();
            }}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) hover:bg-(--app-bg-3) transition-colors"
          >
            <span>Miembros y roles</span>
            <span className="text-xs text-(--app-text)/50">Ver</span>
          </button>

          {!editable && (
            <p className="text-[11px] text-(--app-text)/45 leading-relaxed">
              Solo el propietario y los administradores cambian el espacio. Si necesitas algo,
              pídeselo a quien lo creó.
            </p>
          )}
        </div>
      )}

      {tab === 'invitaciones' && (
        <div className="space-y-3">
          {remote ? (
            <>
              <button
                type="button"
                onClick={() => void create()}
                disabled={inviteBusy}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6B2ED6] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
              >
                {inviteBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                ) : (
                  <UserPlus className="w-4 h-4" aria-hidden />
                )}
                Crear invitación · caduca en 7 días · 10 usos
              </button>

              {lastInvite && (
                <div className="rounded-lg bg-[#A3F51E]/10 border border-[#A3F51E]/30 p-3">
                  <p className="text-xs text-(--app-text)/70 mb-1.5">Enlace para compartir:</p>
                  <code className="block text-xs text-[#A3F51E] break-all mb-2">{lastInvite}</code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(lastInvite).catch(() => undefined);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1A1A1D] border border-white/10 text-xs text-(--app-text) hover:bg-[#242428]"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5" aria-hidden />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden />
                    )}
                    {copied ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              )}

              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-(--app-text)/55 mb-1.5">
                  Activas
                </p>
                {invites === null ? (
                  <p className="text-xs text-(--app-text)/50">Leyendo…</p>
                ) : invites.length === 0 ? (
                  <p className="text-xs text-(--app-text)/50">
                    No hay invitaciones. Crea una y comparte el enlace.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {invites.map((invite) => (
                      <li
                        key={invite.code}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10"
                      >
                        <Link2
                          className="w-3.5 h-3.5 text-(--app-text)/40 flex-shrink-0"
                          aria-hidden
                        />
                        <code className="text-xs text-(--app-text)/80 flex-1 truncate">
                          {invite.code}
                        </code>
                        <span className="text-[11px] text-(--app-text)/45 tabular-nums whitespace-nowrap">
                          {invite.uses}
                          {invite.maxUses ? `/${invite.maxUses}` : ''} usos
                        </span>
                        <button
                          type="button"
                          onClick={() => void revoke(invite.code)}
                          aria-label={`Revocar invitación ${invite.code}`}
                          className="p-1 rounded text-(--app-text)/45 hover:text-[#F04452] hover:bg-[#F04452]/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="text-[11px] text-(--app-text)/45 leading-relaxed">
                Quien abra el enlace verá el nombre y la descripción antes de entrar. Solo se puede
                unir con invitación: el espacio no aparece en su lista por su cuenta.
              </p>
            </>
          ) : (
            <p className="text-sm text-(--app-text)/60 leading-relaxed">
              Este es un espacio local de prueba: no tiene invitaciones. Crea un servidor de verdad
              (con sesión) para poder invitar.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
