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
            <ShieldCheck className="w-5 h-5 text-[#7C5CFF]" aria-hidden />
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
            <div className="mb-4 rounded-lg bg-[#F0B232]/10 border border-[#F0B232]/30 px-3 py-2.5">
              <p className="text-xs text-[#F0B232] font-medium mb-1">Modo local</p>
              <p className="text-xs text-(--app-text)/70 leading-relaxed">
                El backend aún no está conectado, así que tu cuenta se guarda solo en este
                dispositivo. Todo funciona; cuando lo conectes, aquí podrás entrar con Google,
                Discord o correo y tus mensajes se sincronizarán entre dispositivos.
              </p>
            </div>
          )}

          {mode === 'done' ? (
            <div className="text-center py-6">
              <CheckCircle2 className="w-12 h-12 text-[#3BA55D] mx-auto mb-3" aria-hidden />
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
                    <button
                      type="button"
                      disabled={busy || !configured}
                      onClick={() => void provider('google')}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#1f1f1f] text-sm font-semibold hover:bg-white/90 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      Continuar con Google
                    </button>
                    <button
                      type="button"
                      disabled={busy || !configured}
                      onClick={() => void provider('discord')}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#5865F2] text-white text-sm font-semibold hover:bg-[#4752C4] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      Continuar con Discord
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
                <p className="mt-3 text-xs text-[#ED4245] bg-[#ED4245]/10 border border-[#ED4245]/30 rounded-md px-2.5 py-2">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={() => void submit()}
                disabled={busy || !email || (mode !== 'magic' && password.length < 6)}
                className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C5CFF] text-white text-sm font-semibold hover:bg-[#6b4de0] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                {mode === 'signup' ? 'Crear cuenta' : mode === 'magic' ? 'Enviar enlace mágico' : 'Entrar'}
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                {mode === 'signin' && (
                  <>
                    <button type="button" onClick={() => switchMode('signup')} className="text-[#7C5CFF] hover:underline">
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
        className="w-full px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C5CFF]/60"
      />
    </label>
  );
}
