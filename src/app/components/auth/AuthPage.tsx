import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, Mail } from 'lucide-react';
import {
  signInWithEmail,
  signInWithMagicLink,
  signInWithProvider,
  signUpWithEmail,
  type RemoteUser,
} from '../../lib/backend';
import { isBackendConfigured } from '../../lib/supabaseClient';
import { APP_NAME } from '../../lib/brand';
import { LogoWordmark } from '../brand/Logo';

type Mode = 'signin' | 'signup' | 'magic' | 'done';

interface AuthPageProps {
  /** Se llama al entrar. La app navega a la pantalla principal. */
  onAuthenticated: (user: RemoteUser) => void;
  /** Salir sin cuenta: la app sigue en modo local. */
  onSkip: () => void;
}

/**
 * Pantalla de acceso (`#/auth`).
 *
 * Es una página completa, no un modal: entrar o registrarse es el primer paso
 * real del producto, y esconderlo tras un engranaje de ajustes no tiene
 * sentido. Se puede saltar y usar la app en modo local — no se obliga a crear
 * cuenta para mirar, pero sí para tener mensajes que viajen contigo.
 *
 * `?next=` guarda a dónde volver tras el login.
 */
export function AuthPage({ onAuthenticated, onSkip }: AuthPageProps) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = isBackendConfigured();

  useEffect(() => {
    document.title = `Entrar · ${APP_NAME}`;
  }, []);

  const submit = async () => {
    setError(null);
    setNotice(null);
    if (!configured) {
      setError(
        'Este build no tiene servidor conectado, así que no puede crear cuentas. Puedes seguir usando RYVAK en modo local.',
      );
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const res = await signUpWithEmail(email, password, name);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        if (res.data.needsConfirmation) {
          setMode('done');
          setNotice('Te enviamos un correo para confirmar tu cuenta. Revisa también el spam.');
        } else {
          // Sin confirmación por correo, la sesión ya existe: entrar directo.
          const session = await signInWithEmail(email, password);
          if (session.ok) onAuthenticated(session.data);
          else setError(session.error);
        }
        return;
      }
      if (mode === 'magic') {
        const res = await signInWithMagicLink(email);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setMode('done');
        setNotice('Revisa tu correo: el enlace abre RYVAK con tu cuenta ya iniciada.');
        return;
      }
      const res = await signInWithEmail(email, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.data);
    } finally {
      setBusy(false);
    }
  };

  const provider = async () => {
    setError(null);
    if (!configured) {
      setError(
        'Discord ya está configurado en el proyecto, pero falta encender el proveedor en Supabase. Mientras tanto puedes usar la app en modo local.',
      );
      return;
    }
    setBusy(true);
    const res = await signInWithProvider('discord');
    setBusy(false);
    if (!res.ok) setError(res.error);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
  };

  // Los datos son válidos. Si además no hay backend, el clic explica qué falta
  // en vez de dejar un botón muerto que parece roto.
  const filledIn = email.length > 0 && (mode === 'magic' || password.length >= 6);
  const canSubmit = filledIn && !busy;

  return (
    <div className="size-full min-h-screen overflow-y-auto bg-[#0A0A0B] text-(--app-text) font-['Inter',sans-serif] flex flex-col">
      {/* Barra superior: volver y logo, discretos. */}
      <header className="flex items-center justify-between px-5 py-4 shrink-0">
        <button
          type="button"
          onClick={onSkip}
          className="flex items-center gap-1.5 text-sm text-(--app-text)/60 hover:text-(--app-text) transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          Volver
        </button>
        <LogoWordmark height={16} />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-10">
        <div className="w-full max-w-[400px]">
          <div className="text-center mb-7">
            <h1 className="text-2xl font-bold tracking-tight mb-1.5">
              {mode === 'signup' ? 'Crea tu cuenta' : `Entra a ${APP_NAME}`}
            </h1>
            <p className="text-sm text-(--app-text)/55 leading-relaxed">
              {mode === 'signup'
                ? 'Un nick, tu Discord y ya estás dentro.'
                : 'Tu gente, tus canales y tus partidas en un solo sitio.'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#121214] border border-white/10 p-6 shadow-2xl">
            {!configured && (
              <div className="mb-5 rounded-lg bg-[#F5B324]/10 border border-[#F5B324]/30 px-3 py-2.5">
                <p className="text-xs text-[#F5B324] font-medium mb-1">Modo local</p>
                <p className="text-xs text-(--app-text)/70 leading-relaxed">
                  No hay servidor conectado en este build, así que no hay cuentas. Puedes usar
                  RYVAK igual: tu perfil se guarda en este navegador.
                </p>
              </div>
            )}

            {mode === 'done' ? (
              <div className="text-center py-4">
                <CheckCircle2 className="w-12 h-12 text-[#A3F51E] mx-auto mb-3" aria-hidden />
                <p className="text-sm font-medium mb-1">Casi listo</p>
                <p className="text-xs text-(--app-text)/65 leading-relaxed">{notice}</p>
                <button
                  type="button"
                  onClick={onSkip}
                  className="mt-5 px-4 py-2 rounded-lg bg-[#1A1A1D] text-sm hover:bg-[#242428] transition-colors"
                >
                  Seguir en modo local
                </button>
              </div>
            ) : (
              <>
                {mode !== 'magic' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void provider()}
                      className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-[#5865F2] text-white text-sm font-bold hover:bg-[#4752C4] active:scale-[0.99] transition-all disabled:opacity-60 disabled:pointer-events-none"
                    >
                      <DiscordGlyph className="w-5 h-5" />
                      Continuar con Discord
                    </button>
                    <div className="flex items-center gap-3 my-5">
                      <div className="flex-1 h-px bg-white/10" />
                      <span className="text-[11px] text-(--app-text)/40 uppercase tracking-wider">o</span>
                      <div className="flex-1 h-px bg-white/10" />
                    </div>
                  </>
                )}

                <div className="space-y-3">
                  {mode === 'signup' && (
                    <Field
                      label="Nombre de jugador"
                      value={name}
                      onChange={setName}
                      placeholder="TuNick"
                      autoComplete="nickname"
                    />
                  )}
                  <Field
                    label="Correo"
                    value={email}
                    onChange={setEmail}
                    placeholder="tu@correo.com"
                    type="email"
                    autoComplete="email"
                  />
                  {mode !== 'magic' && (
                    <Field
                      label="Contraseña"
                      value={password}
                      onChange={setPassword}
                      placeholder="Mínimo 6 caracteres"
                      type="password"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      onEnter={canSubmit ? () => void submit() : undefined}
                    />
                  )}
                </div>

                {error && (
                  <p
                    role="alert"
                    className="mt-3 text-xs text-[#F04452] bg-[#F04452]/10 border border-[#F04452]/30 rounded-md px-2.5 py-2 leading-relaxed"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={!canSubmit}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                  {mode === 'signup'
                    ? 'Crear cuenta'
                    : mode === 'magic'
                      ? 'Enviar enlace'
                      : 'Entrar'}
                </button>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {mode === 'signin' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="text-[#9D6BFF] hover:underline font-medium"
                      >
                        Crear cuenta
                      </button>
                      <button
                        type="button"
                        onClick={() => switchMode('magic')}
                        className="text-(--app-text)/60 hover:text-(--app-text) transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5 inline mr-1" aria-hidden />
                        Enlace mágico
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="text-(--app-text)/60 hover:text-(--app-text) transition-colors"
                    >
                      Ya tengo cuenta
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          <p className="mt-5 text-center text-[11px] text-(--app-text)/40 leading-relaxed px-2">
            Al crear cuenta aceptas convivir sin acoso ni estafas. Los menores de 13 años
            necesitan autorización; las cuentas de menores tienen las protecciones activadas
            por defecto.
          </p>
        </div>
      </main>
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
  onEnter?: () => void;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  autoComplete,
  onEnter,
}: FieldProps) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/55 mb-1.5">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Enter en el último campo envía: en móvil el teclado tapa el botón.
          if (e.key === 'Enter' && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full px-3 py-2.5 rounded-lg bg-[#0A0A0B] border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/35 focus:outline-none focus:border-[#7C3AED]/70 focus:ring-1 focus:ring-[#7C3AED]/30 transition-colors"
      />
    </label>
  );
}
