import { useState } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, LogOut, Pencil, X } from 'lucide-react';
import { useAppState, actions } from '../store/store';
import { signOut } from '../lib/backend';
import { getAccount } from '../lib/sync';
import { saveProfile as saveProfileRemote } from '../lib/profile';
import { OWN_USER_ID } from '../store/seed';
import { Avatar } from './Avatar';
import { IconButton } from './ui/IconButton';
import profileEffectAurora from '../../../img/profile-effect-aurora.jpg';

/** Tarjeta de perfil del usuario propio, con edición de nombre en línea. */
export function MyProfileCard() {
  const state = useAppState();
  // El usuario propio puede no estar en el mapa: una cuenta nueva arranca sin
  // nadie en `users` y el perfil real viene de Supabase.
  const me = state.users[OWN_USER_ID];
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(state.profile.name);
  const [signingOut, setSigningOut] = useState(false);

  /**
   * Guarda el nombre visible.
   *
   * Antes solo tocaba el estado en memoria y la tarjeta decía "se guarda en tu
   * navegador": recargabas y volvía el nombre anterior. Ahora se escribe en
   * `nx_profiles` si hay sesión, y si falla se revierte en pantalla para no
   * dejar un nombre que no está guardado en ningún sitio.
   */
  const save = async () => {
    const clean = name.trim();
    const previous = state.profile.name;
    if (!clean) {
      setName(previous);
      setEditing(false);
      return;
    }

    actions.updateProfile({ name: clean });
    setEditing(false);

    const account = getAccount();
    if (account?.id) {
      const saved = await saveProfileRemote({ userId: account.id, displayName: clean });
      if (!saved.ok) {
        actions.updateProfile({ name: previous });
        setName(previous);
      }
    }
  };

  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        side="top"
        align="start"
        sideOffset={12}
        aria-label="Tu perfil"
        className="z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/10 bg-(--app-bg-1)/95 backdrop-blur-2xl shadow-2xl overflow-hidden outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
      >
        <div className="relative h-20 overflow-hidden">
          {state.profile.banner ? (
            <img src={state.profile.banner} alt="Tu banner de perfil" className="w-full h-full object-cover" />
          ) : (
            <img src={profileEffectAurora} alt="" aria-hidden className="w-full h-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 to-(--app-bg-1)/75" />
        </div>

        <div className="px-4 -mt-10 mb-4">
          <Avatar
            initials={state.profile.name.slice(0, 2).toUpperCase()}
            name={state.profile.name}
            size={72}
            status={me?.status ?? 'online'}
            image={state.profile.avatar}
            className="border-4 border-(--app-bg-1) shadow-xl rounded-full"
          />
        </div>

        <div className="px-4 pb-4">
          <div className="bg-(--app-bg-2)/80 rounded-xl p-4 border border-white/5 mb-4">
            {editing ? (
              <div className="flex items-center gap-2">
                <label htmlFor="profile-name" className="sr-only">
                  Nombre visible
                </label>
                <input
                  id="profile-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void save();
                    if (e.key === 'Escape') {
                      setName(state.profile.name);
                      setEditing(false);
                    }
                  }}
                  autoFocus
                  className="flex-1 bg-(--app-bg-1) border border-[#7C3AED]/50 rounded-md px-2 py-1 text-base font-bold text-(--app-text) focus:outline-none"
                />
                <IconButton label="Guardar nombre" size="sm" tone="success" onClick={() => void save()}>
                  <Check className="w-4 h-4" aria-hidden />
                </IconButton>
                <IconButton
                  label="Cancelar"
                  size="sm"
                  onClick={() => {
                    setName(state.profile.name);
                    setEditing(false);
                  }}
                >
                  <X className="w-4 h-4" aria-hidden />
                </IconButton>
              </div>
            ) : (
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-bold text-xl text-(--app-text) truncate">
                  {state.profile.name}
                </h3>
                <IconButton label="Editar nombre visible" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="w-3.5 h-3.5" aria-hidden />
                </IconButton>
              </div>
            )}
            <p className="text-sm text-(--app-text)/60 mb-3">@{state.profile.handle}</p>

            {/*
              Esto decía "En línea" con un punto verde fijo, tanto si tenías
              sesión como si no. No hay sistema de presencia para el perfil
              propio (solo dentro de las salas de voz), así que se distingue lo
              que sí se sabe: si hay cuenta conectada o estás en local.
            */}
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className={`w-3 h-3 rounded-full ${getAccount() ? 'bg-[#A3F51E]' : 'bg-[#6B6B78]'}`}
              />
              <span className="text-sm font-medium text-(--app-text)/85">
                {getAccount() ? 'Conectado con tu cuenta' : 'Solo en este navegador'}
              </span>
            </div>
          </div>

          <div className="bg-(--app-bg-2)/80 rounded-xl p-4 border border-white/5">
            <h4 className="text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide mb-2">
              Sobre mí
            </h4>
            {/*
              Antes había una frase inventada ("Diseñando y construyendo
              interfaces premium") que salía como biografía de cualquiera.
              Mientras no exista el campo, es mejor no inventar nada.
            */}
            <p className="text-sm text-(--app-text)/60 leading-relaxed">
              Todavía no hay biografía. Se añadirá con el perfil público.
            </p>
          </div>

          {/* Salida de la cuenta.
              Se añade aquí, además de en Ajustes, porque es donde se busca:
              uno hace clic en su propio nombre para salir. Al cerrar sesión
              la app vuelve a la pantalla de acceso (el gate depende de la
              sesión), así que no se queda nadie dentro. */}
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              await signOut();
              // La suscripción de sesión de la app se encarga de desmontar;
              // recargar garantiza un estado limpio aunque el evento falle.
              window.location.hash = '#/auth';
              window.location.reload();
            }}
            className="mt-2 w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-white/10 text-sm text-(--app-text)/70 hover:text-[#F04452] hover:border-[#F04452]/40 hover:bg-[#F04452]/10 transition-colors disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" aria-hidden />
            {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}
