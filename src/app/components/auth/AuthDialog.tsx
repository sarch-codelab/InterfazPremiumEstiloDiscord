import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, Mail, ShieldCheck } from 'lucide-react';
import {
  signInWithEmail,
  signInWithMagicLink,
  signInWithProvider,
  signUpWithEmail,
  type RemoteUser,
} from '../../lib/backend';
import { isBackendConfigured } from '../../lib/supabaseClient';
import { APP_NAME } from '../../lib/brand';
import { IconButton } from '../ui/IconButton';

type Mode = 'signin' | 'signup' | 'magic' | 'done';

interface AuthDialogProps {
  onClose: () => void;
  onAuthenticated: (user: RemoteUser) => void;
}

/**
 * Acceso a la cuenta.
 *
 * Sin backend configurado, la app funciona igual y aquí se explica con
 * honestidad que la sesión será local. Con backend, ofrece correo,
 * Google, Discord y enlace mágico.
 */
export function AuthDialog({ onClose, onAuthenticated }: AuthDialogProps) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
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
        const res = await signUpWithEmail(email, password, name);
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
      if (mode === 'magic') {
        const res = await signInWithMagicLink(email);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setMode('done');
        setNotice('Revisa tu correo: el enlace entra directo a tu cuenta.');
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

  const provider = async (p: 'google' | 'discord') => {
    setError(null);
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
                El backend aún no está conectado, así que tu cuenta se guarda solo en este
                dispositivo. Todo funciona; cuando lo conectes, aquí podrás entrar con Google,
                Discord o correo y tus mensajes se sincronizarán entre dispositivos.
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
              {mode !== 'magic' && (
                <>
                  <div className="space-y-2 mb-4">
                    {/* Discord primero y a todo el ancho: es donde ya vive la
                        comunidad gamer. Se respeta su azul de marca para que
                        el boton se reconozca como proveedor, no como accion
                        propia del producto. */}
                    <button
                      type="button"
                      disabled={busy || !configured}
                      onClick={() => void provider('discord')}
                      className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-[#5865F2] text-white text-sm font-bold hover:bg-[#4752C4] active:scale-[0.99] disabled:opacity-40 disabled:pointer-events-none transition-all"
                    >
                      <DiscordGlyph className="w-5 h-5" />
                      Continuar con Discord
                    </button>
                    <button
                      type="button"
                      disabled={busy || !configured}
                      onClick={() => void provider('google')}
                      className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-(--app-bg-3) text-(--app-text) text-sm font-semibold hover:bg-(--app-bg-4) disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      <GoogleGlyph className="w-4 h-4" />
                      Continuar con Google
                    </button>
                  </div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex-1 h-px bg-white/10" />
                    <span className="text-[11px] text-(--app-text)/50 uppercase tracking-wider">o</span>
                    <div className="flex-1 h-px bg-white/10" />
                  </div>
                </>
              )}

              <div className="space-y-2.5">
                {mode === 'signup' && (
                  <Field label="Nombre de jugador" value={name} onChange={setName} placeholder="TuNick" autoComplete="nickname" />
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
                    placeholder="Mínimo 8 caracteres"
                    type="password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  />
                )}
              </div>

              {error && (
                <p className="mt-3 text-xs text-[#F04452] bg-[#F04452]/10 border border-[#F04452]/30 rounded-md px-2.5 py-2">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy || !email || (mode !== 'magic' && password.length < 6)}
                className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                {mode === 'signup' ? 'Crear cuenta' : mode === 'magic' ? 'Enviar enlace mágico' : 'Entrar'}
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                {mode === 'signin' && (
                  <>
                    <button type="button" onClick={() => switchMode('signup')} className="text-[#9D6BFF] hover:underline">
                      Crear cuenta
                    </button>
                    <button type="button" onClick={() => switchMode('magic')} className="text-(--app-text)/70 hover:text-(--app-text)">
                      <Mail className="w-3.5 h-3.5 inline mr-1" aria-hidden />
                      Enlace mágico
                    </button>
                  </>
                )}
                {mode !== 'signin' && (
                  <button type="button" onClick={() => switchMode('signin')} className="text-(--app-text)/70 hover:text-(--app-text)">
                    Ya tengo cuenta
                  </button>
                )}
              </div>

              <p className="mt-4 text-[11px] text-(--app-text)/50 leading-relaxed">
                Las cuentas de menores de 13 años no se crean sin autorización. Si eres menor,
                actívalo en Seguridad y las protecciones se configuran solas.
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

function GoogleGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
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
}

function Field({ label, value, onChange, placeholder, type = 'text', autoComplete }: FieldProps) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/60 mb-1">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
      />
    </label>
  );
}
