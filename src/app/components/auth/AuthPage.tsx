import { useEffect, useId, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import {
  signInWithEmail,
  signInWithProvider,
  signUpWithEmail,
  type RemoteUser,
} from '../../lib/backend';
import { isBackendConfigured } from '../../lib/supabaseClient';
import { APP_NAME } from '../../lib/brand';
import { LogoWordmark } from '../brand/Logo';

type Mode = 'signin' | 'signup' | 'done';

interface AuthPageProps {
  /** Se llama al entrar. La app navega a la pantalla principal. */
  onAuthenticated: (user: RemoteUser) => void;
}

/**
 * Pantalla de acceso (`#/auth`).
 *
 * Es una página completa, no un modal: entrar o registrarse es el primer paso
 * real del producto, y esconderlo tras un engranaje de ajustes no tiene
 * sentido.
 *
 * No hay salida: sin sesión no se entra. El botón "Volver" que había antes
 * dejaba pasar a la app sin cuenta, así que el login era decorativo.
 */
export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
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
        'Este build no tiene servidor conectado. Sin servidor no hay cuentas y no se puede entrar.',
      );
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const res = await signUpWithEmail(email, password, name, ageNumber);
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
        'Discord está configurado en el proyecto pero falta encender el proveedor en Supabase. No se puede entrar sin él.',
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
  const ageNumber = Number(age);
  const ageValid = Number.isInteger(ageNumber) && ageNumber >= 13 && ageNumber <= 120;
  const underage =
    age.trim() !== '' && Number.isInteger(ageNumber) && ageNumber > 0 && ageNumber < 13;
  const filledIn = email.length > 0 && password.length >= 6 && (mode !== 'signup' || ageValid);
  const canSubmit = filledIn && !busy;

  return (
    <div
      className="size-full min-h-screen overflow-y-auto text-(--app-text) font-['Inter',sans-serif] flex flex-col bg-[#0A0A0B]"
      style={{
        // El arte va fijo detrás: si hiciera scroll, el formulario "nadaría"
        // sobre una imagen que se mueve.
        backgroundImage:
          'linear-gradient(180deg, rgba(10,10,11,0.55) 0%, rgba(10,10,11,0.78) 45%, rgba(10,10,11,0.92) 100%), url(/brand/auth-bg.webp)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Salida al SITIO, no a la app.
          El error anterior fue quitar toda salida: sin sesión no había forma
          de irse. Lo correcto es que la puerta de salida lleve fuera del
          producto (a la landing), nunca dentro sin cuenta. */}
      <header className="flex items-center justify-between px-5 py-5 shrink-0">
        <a
          href="/"
          className="flex items-center gap-1.5 text-sm text-(--app-text)/55 hover:text-(--app-text) transition-colors"
        >
          <ArrowLeftIcon />
          Ir al sitio
        </a>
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
                ? 'Tu nick, tu correo y ya estás dentro.'
                : 'Tu gente, tus canales y tus partidas en un solo sitio.'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#121214] border border-white/10 p-6 shadow-2xl">
            {!configured && (
              <div className="mb-5 rounded-lg bg-[#F5B324]/10 border border-[#F5B324]/30 px-3 py-2.5">
                <p className="text-xs text-[#F5B324] font-medium mb-1">Modo local</p>
                <p className="text-xs text-(--app-text)/70 leading-relaxed">
                  No hay servidor conectado en este build, así que no hay cuentas. Puedes usar RYVAK
                  igual: tu perfil se guarda en este navegador.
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
                  onClick={() => switchMode('signin')}
                  className="mt-5 px-4 py-2 rounded-lg bg-[#1A1A1D] text-sm hover:bg-[#242428] transition-colors"
                >
                  Volver a entrar
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-3">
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
                      {underage && (
                        <p
                          role="alert"
                          className="text-xs text-[#F5B324] bg-[#F5B324]/10 border border-[#F5B324]/30 rounded-md px-2.5 py-2 leading-relaxed"
                        >
                          RYVAK es para mayores de 13 años. Si eres menor, pide a un adulto que
                          revise las normas antes de crear la cuenta.
                        </p>
                      )}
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
                    onEnter={canSubmit ? () => void submit() : undefined}
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="mt-3 text-xs text-[#F04452] bg-[#F04452]/10 border border-[#F04452]/30 rounded-md px-2.5 py-2 leading-relaxed"
                  >
                    {error}
                  </p>
                )}

                {/*
                  La acción principal es la de la cuenta: entrar con correo.

                  El azul de Discord estuvo arriba, del tamaño de un botón
                  principal, y tapaba el formulario: la gente leía «entra» y
                  acababa en una cuenta de Discord. Se baja abajo, separado por
                  el «o», y se ofrece ya con la cuenta hecha —es un atajo para
                  no escribir la contraseña, no la única puerta—.
                */}
                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={!canSubmit}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white text-sm font-bold hover:bg-[#6B2ED6] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
                  {mode === 'signup' ? 'Crear cuenta' : 'Entrar'}
                </button>

                <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                  {mode === 'signin' ? (
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="text-[#9D6BFF] hover:underline font-medium"
                    >
                      Crear cuenta
                    </button>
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

                <div className="flex items-center gap-3 mt-5 mb-4">
                  <div className="flex-1 h-px bg-white/10" />
                  <span className="text-[11px] text-(--app-text)/40 uppercase tracking-wider">
                    o
                  </span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void provider()}
                  className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#5865F2]/15 border border-[#5865F2]/35 text-white text-sm font-semibold hover:bg-[#5865F2]/25 hover:border-[#5865F2]/55 active:scale-[0.99] transition-all disabled:opacity-60 disabled:pointer-events-none"
                >
                  <DiscordGlyph className="w-4.5 h-4.5" />
                  Continuar con Discord
                </button>
                {/*
                  Qué trae y qué no trae Discord.

                  Se preguntó por esto tal cual: «¿no trajo nada de mi Discord?».
                  Con el permiso `identify` solo llegan tu nombre y tu foto; los
                  mensajes y los servidores de Discord no los da la API sin
                  permisos de bot que aquí no existen. Decirlo antes es mejor que
                  dejar que se espere una importación que no va a ocurrir.
                */}
                <p className="mt-2.5 text-[11px] text-(--app-text)/45 leading-relaxed text-center">
                  Entra con tu cuenta de Discord y traemos tu nombre, tu @ y tu foto. Eso es lo
                  único que llega: tus servidores, tus canales y tus mensajes de Discord{' '}
                  <strong className="font-semibold text-(--app-text)/60">no</strong> se pueden
                  importar y se quedan donde están.
                </p>
              </>
            )}
          </div>

          <p className="mt-5 text-center text-[11px] text-(--app-text)/40 leading-relaxed px-2">
            Al crear cuenta aceptas convivir sin acoso ni estafas. RYVAK es para mayores de 13 años:
            si declaras menos, no se crea la cuenta. Si declaras entre 13 y 17, tu perfil queda
            marcado como menor y{' '}
            <strong className="font-semibold">nadie puede enviarte mensajes directos</strong>, ni
            siquiera desde la app.
          </p>
        </div>
      </main>
    </div>
  );
}

/** Flecha de vuelta. Inline para no arrastrar un icono entero por esto. */
function ArrowLeftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="w-4 h-4"
      aria-hidden
    >
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
  onEnter,
  revealable = false,
}: FieldProps) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  // El campo se asocia a su etiqueta por `htmlFor`, no envolviéndolo: el ojito
  // es un botón y un botón dentro de un `<label>` arrastra el foco al input.
  const id = useId();
  // Solo se convierte en `text` si quien lo pide es una contraseña: así el
  // ojito no puede "revelar" el correo ni el nick.
  const secret = revealable && type === 'password';
  const inputType = secret ? (shown ? 'text' : 'password') : type;

  return (
    <div className="block">
      <label
        htmlFor={id}
        className="block text-[11px] font-semibold uppercase tracking-wider text-(--app-text)/55 mb-1.5"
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
            // Enter en el último campo envía: en móvil el teclado tapa el botón.
            if (e.key === 'Enter' && onEnter) {
              e.preventDefault();
              onEnter();
            }
            // El aviso de Bloq Mayús solo tiene sentido mientras se escribe a
            // ciegas: en cuanto se revela la contraseña, sobra.
            if (secret && !shown) setCaps(e.getModifierState?.('CapsLock') ?? false);
          }}
          // Al soltar la tecla también: si el aviso aparece al escribir, tiene
          // que desaparecer al desactivar Bloq Mayús sin salir del campo.
          onKeyUp={(e) => {
            if (secret && !shown) setCaps(e.getModifierState?.('CapsLock') ?? false);
          }}
          onBlur={() => setCaps(false)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`w-full px-3 py-2.5 rounded-lg bg-[#0A0A0B] border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/35 focus:outline-none focus:border-[#7C3AED]/70 focus:ring-1 focus:ring-[#7C3AED]/30 transition-colors ${
            secret ? 'pr-11' : ''
          }`}
        />
        {secret && (
          <button
            type="button"
            onClick={() => setShown((v) => !v)}
            // `aria-pressed` deja claro a un lector de pantalla que es un
            // interruptor, no una acción de un solo tiro.
            aria-pressed={shown}
            aria-label={shown ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
            title={shown ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
            className="absolute inset-y-0 right-0 w-10 flex items-center justify-center rounded-r-lg text-(--app-text)/45 hover:text-(--app-text) transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#7C3AED]/60"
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
        <p className="mt-1.5 text-[11px] text-[#F5B324] leading-relaxed" role="status">
          Bloq Mayús está activado.
        </p>
      )}
    </div>
  );
}
