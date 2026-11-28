import { useEffect, useId, useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import {
  signInWithEmail,
  signInWithProvider,
  signUpWithEmail,
  type RemoteUser,
} from '../../lib/backend';
import { isBackendConfigured } from '../../lib/supabaseClient';
import { APP_NAME } from '../../lib/brand';
import { IconButton } from '../ui/IconButton';

type Mode = 'signin' | 'signup' | 'done';

interface AuthDialogProps {
  onClose: () => void;
  onAuthenticated: (user: RemoteUser) => void;
}

/**
 * Acceso a la cuenta.
 *
 * Sin backend configurado, la app funciona igual y aquí se explica con
 * honestidad que la sesión será local. Con backend ofrece, por orden de
 * importancia: Discord, enlace mágico y correo con contraseña.
 */
export function AuthDialog({ onClose, onAuthenticated }: AuthDialogProps) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = isBackendConfigured();

  // Escape cierra el diálogo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        const ageNumber = Number(age);
        if (!Number.isInteger(ageNumber) || ageNumber < 13) {
          setError('RYVAK es para mayores de 13 años.');
          return;
        }
        const res = await signUpWithEmail(email, password, name, ageNumber);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        if (res.data.needsConfirmation) {
          setMode('done');
          setNotice('Te enviamos un correo para confirmar tu cuenta.');
        } else {
          onClose();
        }
        return;
      }
      const res = await signInWithEmail(email, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.data);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  /**
   * Login con proveedor. Si no hay backend, se explica en vez de no hacer nada:
   * un botón que ignora el clic parece roto y no lo está, simplemente falta
   * la pieza del servidor.
   */
  const provider = async (p: 'discord') => {
    setError(null);
    if (!configured) {
      setError(
        'Discord necesita el servidor de RYVAK conectado. Mientras tanto, tu perfil se guarda solo en este navegador y puedes usar todo lo demás.',
      );
      return;
    }
    setBusy(true);
    const res = await signInWithProvider(p);
    setBusy(false);
    if (!res.ok) setError(res.error);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-(--app-bg-2) border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#9D6BFF]" aria-hidden />
            <h2 id="auth-title" className="font-bold text-(--app-text) text-sm">
              {mode === 'signup' ? 'Crear cuenta' : `Entrar a ${APP_NAME}`}
            </h2>
          </div>
          <IconButton label="Cerrar acceso" size="sm" onClick={onClose}>
            <ArrowLeft className="w-4 h-4" aria-hidden />
          </IconButton>
        </div>

        <div className="p-5">
          {!configured && (
            <div className="mb-4 rounded-lg bg-[#F5B324]/10 border border-[#F5B324]/30 px-3 py-2.5">
              <p className="text-xs text-[#F5B324] font-medium mb-1">Modo local</p>
              <p className="text-xs text-(--app-text)/70 leading-relaxed">
                Ahora mismo no hay servidor conectado, así que{' '}
                <strong>no hay cuentas ni contraseñas</strong>: tu perfil vive solo en este
                navegador y todo lo demás funciona igual. Discord se enciende en cuanto RYVAK tenga
                su propio backend, con el botón de abajo.
              </p>
            </div>
          )}

          {mode === 'done' ? (
            <div className="text-center py-6">
              <CheckCircle2 className="w-12 h-12 text-[#A3F51E] mx-auto mb-3" aria-hidden />
              <p className="text-sm text-(--app-text) font-medium mb-1">Casi listo</p>
              <p className="text-xs text-(--app-text)/70">{notice}</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 px-4 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-(--app-bg-4)"
              >
                Volver a la app
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {mode === 'signup' && (
                  <>
                    <Field
                      label="Nombre de jugador"
                      value={name}
                      onChange={setName}
                      placeholder="TuNick"
                      autoComplete="nickname"
                    />
                    <Field
                      label="Edad"
                      value={age}
                      onChange={setAge}
                      placeholder="Tu edad"
                      type="number"
                      autoComplete="off"
                    />
                  </>
                )}
                <Field
                  label="Correo"
                  value={email}
                  onChange={setEmail}
                  placeholder="tu@correo.com"
                  type="email"
                  autoComplete="email"
                />
                <Field
                  label="Contraseña"
                  value={password}
                  onChange={setPassword}
                  placeholder="Mínimo 6 caracteres"
                  type="password"
                  revealable
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
              </div>

              {error && (
                <p className="mt-3 text-xs text-[#F04452] bg-[#F04452]/10 border border-[#F04452]/30 rounded-md px-2.5 py-2">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!configured) {
                    setError(
                      'Para crear una cuenta hace falta el servidor conectado. Por ahora el perfil es local.',
                    );
                    return;
                  }
                  void submit();
                }}
                disabled={busy || (configured && (!email || password.length < 6))}
                className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                {mode === 'signup' ? 'Crear cuenta' : 'Entrar'}
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="text-[#9D6BFF] hover:underline"
                  >
                    Crear cuenta
                  </button>
                )}
                {mode === 'signup' && (
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="text-(--app-text)/70 hover:text-(--app-text)"
                  >
                    Ya tengo cuenta
                  </button>
                )}
              </div>

              {/* Discord es el único proveedor social, y va abajo: el acceso
                  que se ve primero es el de la cuenta. Azul de marca propio
                  del proveedor para que se reconozca como tal, pero como
                  atajo secundario, no como el botón que tapa el formulario. */}
              <div className="flex items-center gap-3 mt-5 mb-4">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-[11px] text-(--app-text)/50 uppercase tracking-wider">o</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void provider('discord')}
                aria-describedby={!configured ? 'discord-sin-backend' : undefined}
                className={`w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all active:scale-[0.99] ${
                  configured
                    ? 'bg-[#5865F2]/15 border-[#5865F2]/35 text-white hover:bg-[#5865F2]/25 hover:border-[#5865F2]/55'
                    : 'bg-[#5865F2]/10 border-[#5865F2]/20 text-white/45 cursor-not-allowed'
                }`}
              >
                <DiscordGlyph className="w-4.5 h-4.5" />
                Continuar con Discord
              </button>
              {!configured && (
                <p
                  id="discord-sin-backend"
                  className="mt-2 text-[11px] text-(--app-text)/50 text-center leading-relaxed"
                >
                  Se activa cuando el servidor esté conectado.
                </p>
              )}

              <p className="mt-4 text-[11px] text-(--app-text)/50 leading-relaxed">
                RYVAK es para mayores de 13 años. Si declaras entre 13 y 17, tu cuenta queda como
                menor y no recibes mensajes directos de nadie.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Glifo de Discord (marca de terceros, uso nominativo del proveedor). */
function DiscordGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M20.317 4.369a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.6 12.6 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.891.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  /** Solo en la contraseña: permite ver lo escrito y avisa si Bloq Mayús está activo. */
  revealable?: boolean;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  autoComplete,
  revealable = false,
}: FieldProps) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  // El campo se asocia a su etiqueta por `htmlFor`: el ojito es un botón y un
  // botón dentro de un `<label>` arrastra el foco al input.
  const id = useId();
  // El ojito solo existe sobre una contraseña real: nunca revela el correo.
  const secret = revealable && type === 'password';
  const inputType = secret ? (shown ? 'text' : 'password') : type;

  return (
    <div className="block">
      <label
        htmlFor={id}
        className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={inputType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (secret && !shown) setCaps(e.getModifierState?.('CapsLock') ?? false);
          }}
          onKeyUp={(e) => {
            if (secret && !shown) setCaps(e.getModifierState?.('CapsLock') ?? false);
          }}
          onBlur={() => setCaps(false)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60 ${
            secret ? 'pr-10' : ''
          }`}
        />
        {secret && (
          <button
            type="button"
            onClick={() => setShown((v) => !v)}
            aria-pressed={shown}
            aria-label={shown ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
            title={shown ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
            className="absolute inset-y-0 right-0 w-9 flex items-center justify-center rounded-r-lg text-(--app-text)/45 hover:text-(--app-text) transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#7C3AED]/60"
          >
            {shown ? (
              <EyeOff className="w-4 h-4" aria-hidden />
            ) : (
              <Eye className="w-4 h-4" aria-hidden />
            )}
          </button>
        )}
      </div>
      {caps && (
        <p className="mt-1 text-[11px] text-[#F5B324] leading-relaxed" role="status">
          Bloq Mayús está activado.
        </p>
      )}
    </div>
  );
}
