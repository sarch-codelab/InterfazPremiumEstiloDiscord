import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Cloud,
  Keyboard,
  MessageSquare,
  Palette,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { ThemeId } from '../types';
import { actions, useAppState } from '../store/store';
import { getAccount, getSyncState, subscribeSync } from '../lib/sync';
import {
  disablePush,
  enablePush,
  isPushSubscribed,
  pushState,
  type PushState,
} from '../lib/push';
import { isBackendConfigured } from '../lib/supabaseClient';
import { clearLocalSession, signOut, type RemoteUser } from '../lib/backend';
import { IconButton } from './ui/IconButton';

interface SettingsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  /** Cuenta remota activa, si hay backend conectado. */
  account?: RemoteUser | null;
  onOpenAuth?: () => void;
  /** Se llama cuando se cierra sesión, para vaciar la cuenta en el estado. */
  onSignedOut?: () => void;
}

const categories = [
  { icon: User, label: 'Mi Cuenta' },
  { icon: Palette, label: 'Apariencia' },
  { icon: Bell, label: 'Notificaciones' },
  { icon: Shield, label: 'Privacidad' },
  { icon: Keyboard, label: 'Atajos' },
  { icon: MessageSquare, label: 'Texto y Chat' },
  { icon: Cloud, label: 'Cuenta y Sync' },
] as const;

const themeOptions: { id: ThemeId; name: string; description: string; swatches: string[] }[] = [
  { id: 'default', name: 'Predeterminado', description: 'Oscuro equilibrado', swatches: ['#0d0d0d', '#1a1a1a', '#2b2b2b'] },
  { id: 'deep', name: 'Negro profundo', description: 'Negro puro, máximo contraste', swatches: ['#000000', '#0a0a0a', '#151515'] },
  { id: 'gray', name: 'Gris oscuro', description: 'Tonos grises estilo Discord', swatches: ['#202225', '#2b2d31', '#383a40'] },
];

const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

const shortcuts = [
  { keys: ['Ctrl', 'K'], action: 'Buscar (en el chat)' },
  { keys: ['Esc'], action: 'Cerrar menús y diálogos' },
  { keys: ['Enter'], action: 'Enviar mensaje' },
  { keys: ['Shift', 'Enter'], action: 'Salto de línea' },
  { keys: ['↑'], action: 'Editar el último mensaje propio' },
];

/**
 * Notificaciones del sistema (Web Push).
 *
 * El texto anterior decía que hacían falta un backend y una demo. Ya no: hay
 * servidor (`server/push.mjs`) y el service worker recibe. Lo que se muestra
 * ahora es el estado real de este navegador, con el motivo exacto cuando no se
 * puede activar.
 */
function NotificationsSection() {
  const [state, setState] = useState<PushState>(() => pushState());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void isPushSubscribed().then((subscribed) => {
      if (subscribed) setState('subscribed');
    });
  }, []);

  const activate = async () => {
    setBusy(true);
    setError(null);
    const account = getAccount();
    if (!account) {
      setBusy(false);
      setError('Necesitas una cuenta para recibir notificaciones.');
      return;
    }
    const next = await enablePush(account.id);
    setState(next);
    setBusy(false);
  };

  const deactivate = async () => {
    setBusy(true);
    const account = getAccount();
    if (account) await disablePush(account.id);
    setState(pushState());
    setBusy(false);
  };

  return (
    <section className="max-w-2xl bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
      <h3 className="font-semibold text-(--app-text) mb-1">Notificaciones del sistema</h3>
      <p className="text-sm text-(--app-text)/70 mb-4">
        Recibe un aviso en el móvil o en el escritorio cuando te escriban, aunque la app esté cerrada.
      </p>

      {state === 'unsupported' && (
        <p className="text-sm text-[#F5B324]">
          Este navegador no soporta notificaciones push, o la app no tiene las claves configuradas. En iPhone
          hay que instalar la app en la pantalla de inicio primero.
        </p>
      )}

      {state === 'denied' && (
        <p className="text-sm text-[#F04452]">
          Las bloqueaste en este navegador. Para activarlas: candado en la barra de direcciones → Notificaciones
          → Permitir, y recarga.
        </p>
      )}

      {(state === 'default' || state === 'granted') && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void activate()}
          className="px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6B2ED6] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          {busy ? 'Activando…' : 'Activar notificaciones'}
        </button>
      )}

      {state === 'subscribed' && (
        <div className="flex items-center gap-3">
          <span className="text-sm text-[#A3F51E] flex items-center gap-2">
            <Check className="w-4 h-4" aria-hidden /> Activadas en este dispositivo
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void deactivate()}
            className="text-sm text-(--app-text)/60 hover:text-(--app-text) underline"
          >
            Desactivar
          </button>
        </div>
      )}

      {error && <p className="mt-3 text-sm text-[#F04452]">{error}</p>}
    </section>
  );
}

export function SettingsOverlay({
  isOpen,
  onClose,
  account = null,
  onOpenAuth,
  onSignedOut,
}: SettingsOverlayProps) {
  const state = useAppState();
  const [category, setCategory] = useState(0);
  const [nameDraft, setNameDraft] = useState(state.profile.name);
  const [handleDraft, setHandleDraft] = useState(state.profile.handle);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setNameDraft(state.profile.name);
      setHandleDraft(state.profile.handle);
      setError(null);
    }
  }, [isOpen, state.profile.name, state.profile.handle]);

  // Escape para cerrar + foco inicial.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>('button, input')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  }, [isOpen, onClose]);

  /**
   * Lee la imagen validando tipo y tamaño antes de convertirla a data URL.
   * Sin estas comprobaciones un archivo de 30 MB bloquearía la pestaña.
   */
  const readImage = (file: File, onLoad: (dataUrl: string) => void) => {
    setError(null);
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Formato no admitido. Usa PNG, JPG, WEBP o GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError(`La imagen pesa ${(file.size / 1024 / 1024).toFixed(1)} MB. El máximo es 3 MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onLoad(reader.result as string);
    reader.onerror = () => setError('No se pudo leer el archivo.');
    reader.readAsDataURL(file);
  };

  const saveProfile = () => {
    const name = nameDraft.trim();
    const handle = handleDraft.trim().replace(/^@/, '');
    if (!name || !handle) {
      setError('El nombre y el usuario no pueden estar vacíos.');
      return;
    }
    actions.updateProfile({ name, handle });
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1600);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md animate-in fade-in duration-150"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Configuración"
        className="w-full max-w-5xl h-[92vh] sm:h-[85vh] bg-(--app-bg-1) rounded-t-2xl sm:rounded-2xl shadow-2xl border border-white/10 flex overflow-hidden"
      >
        {/* Navegación */}
        <nav aria-label="Secciones de configuración" className="hidden sm:block w-60 bg-(--app-bg-2) p-3 border-r border-white/10 flex-shrink-0">
          <h2 className="text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide px-2 mb-3">
            Configuración
          </h2>
          <ul className="space-y-1">
            {categories.map((cat, idx) => (
              <li key={cat.label}>
                <button
                  type="button"
                  onClick={() => setCategory(idx)}
                  aria-current={category === idx ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                    category === idx
                      ? 'bg-(--app-bg-3) text-white font-medium'
                      : 'text-(--app-text)/70 hover:bg-(--app-bg-3)/60 hover:text-(--app-text)'
                  }`}
                >
                  <cat.icon className="w-4 h-4" aria-hidden />
                  {cat.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex-1 flex flex-col min-w-0">
          {/* Tabs móvil */}
          <div className="sm:hidden flex gap-2 overflow-x-auto px-3 py-2 border-b border-white/10">
            {categories.map((cat, idx) => (
              <button
                key={cat.label}
                type="button"
                onClick={() => setCategory(idx)}
                aria-current={category === idx ? 'page' : undefined}
                className={`flex-shrink-0 px-3 py-1.5 rounded-lg text-xs ${
                  category === idx ? 'bg-(--app-bg-3) text-white' : 'text-(--app-text)/70'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <header className="h-14 px-4 flex items-center justify-between border-b border-white/10">
            <h2 className="font-bold text-(--app-text)">{categories[category].label}</h2>
            <IconButton label="Cerrar configuración" onClick={onClose}>
              <X className="w-5 h-5" aria-hidden />
            </IconButton>
          </header>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 scrollbar-thin">
            {error && (
              <div role="alert" className="mb-4 px-3 py-2 rounded-lg bg-[#F04452]/15 border border-[#F04452]/40 text-sm text-[#ff8a8d]">
                {error}
              </div>
            )}

            {category === 0 && (
              <div className="max-w-2xl space-y-5">
                <section className="bg-(--app-bg-2) rounded-xl border border-white/10 overflow-hidden">
                  <div className="relative h-28">
                    {state.profile.banner ? (
                      <img src={state.profile.banner} alt="Tu banner" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-r from-[#7C3AED] via-[#A3F51E] to-[#F5B324] opacity-60" aria-hidden />
                    )}
                    <div className="absolute bottom-2 right-2 flex gap-2">
                      <label className="px-3 py-1.5 bg-black/70 hover:bg-black/90 text-white text-xs font-medium rounded-md cursor-pointer transition-colors flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" aria-hidden />
                        Cambiar banner
                        <input
                          type="file"
                          accept={ACCEPTED_TYPES.join(',')}
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) readImage(file, (url) => actions.updateProfile({ banner: url }));
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {state.profile.banner && (
                        <button
                          type="button"
                          onClick={() => actions.updateProfile({ banner: null })}
                          className="px-3 py-1.5 bg-black/70 hover:bg-black/90 text-white text-xs font-medium rounded-md"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="flex items-end gap-4 -mt-14 mb-4">
                      <div className="relative">
                        <div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-(--app-bg-2) bg-gradient-to-br from-[#7C3AED] to-[#A3F51E] flex items-center justify-center text-2xl font-bold text-white">
                          {state.profile.avatar ? (
                            <img src={state.profile.avatar} alt="Tu avatar" className="w-full h-full object-cover" />
                          ) : (
                            <span aria-hidden>{state.profile.name.slice(0, 2).toUpperCase()}</span>
                          )}
                        </div>
                        <label className="absolute inset-0 rounded-full bg-black/60 opacity-0 hover:opacity-100 focus-within:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
                          <span className="text-[10px] text-white font-semibold">Cambiar</span>
                          <input
                            type="file"
                            accept={ACCEPTED_TYPES.join(',')}
                            className="sr-only"
                            aria-label="Cambiar avatar"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) readImage(file, (url) => actions.updateProfile({ avatar: url }));
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      {state.profile.avatar && (
                        <button
                          type="button"
                          onClick={() => actions.updateProfile({ avatar: null })}
                          className="mb-2 text-xs px-2 py-1 rounded bg-(--app-bg-3) text-(--app-text)/80 hover:bg-(--app-bg-4) flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden /> Quitar avatar
                        </button>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="settings-name" className="block text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide mb-1.5">
                          Nombre visible
                        </label>
                        <input
                          id="settings-name"
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          className="w-full px-3 py-2 bg-(--app-bg-1) text-(--app-text) text-sm rounded-lg border border-white/10 focus:outline-none focus:border-[#7C3AED]/60"
                        />
                      </div>
                      <div>
                        <label htmlFor="settings-handle" className="block text-xs font-semibold text-(--app-text)/70 uppercase tracking-wide mb-1.5">
                          Usuario
                        </label>
                        <input
                          id="settings-handle"
                          value={handleDraft}
                          onChange={(e) => setHandleDraft(e.target.value)}
                          className="w-full px-3 py-2 bg-(--app-bg-1) text-(--app-text) text-sm rounded-lg border border-white/10 focus:outline-none focus:border-[#7C3AED]/60"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-(--app-text)/60 mt-2">
                      Máximo 3 MB por imagen (PNG, JPG, WEBP o GIF).
                    </p>
                  </div>
                </section>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-(--app-bg-4)"
                  >
                    Cerrar
                  </button>
                  <button
                    type="button"
                    onClick={saveProfile}
                    className="px-4 py-2 rounded-lg bg-[#A3F51E] text-[#0A0A0B] text-sm font-bold hover:bg-[#8FD916] flex items-center gap-1.5"
                  >
                    {savedFlash ? <Check className="w-4 h-4" aria-hidden /> : null}
                    {savedFlash ? 'Guardado' : 'Guardar cambios'}
                  </button>
                </div>
                <p role="status" className="sr-only">
                  {savedFlash ? 'Perfil guardado correctamente' : ''}
                </p>
              </div>
            )}

            {category === 1 && (
              <div className="max-w-2xl space-y-5">
                <section className="bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
                  <h3 className="font-semibold text-(--app-text) mb-1">Tema</h3>
                  <p className="text-sm text-(--app-text)/70 mb-4">
                    Se aplica al instante y se recuerda en este navegador.
                  </p>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {themeOptions.map((option) => {
                      const selected = state.theme === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => actions.setTheme(option.id)}
                          aria-pressed={selected}
                          className={`relative text-left rounded-xl border p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                            selected
                              ? 'border-[#7C3AED] bg-(--app-bg-3)'
                              : 'border-white/10 hover:border-[#7C3AED]/50'
                          }`}
                        >
                          <div className="flex gap-1.5 mb-2">
                            {option.swatches.map((c) => (
                              <span key={c} className="w-5 h-5 rounded-full border border-white/20" style={{ backgroundColor: c }} />
                            ))}
                          </div>
                          <span className="block text-sm font-semibold text-(--app-text)">{option.name}</span>
                          <span className="block text-xs text-(--app-text)/60">{option.description}</span>
                          {selected && (
                            <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#7C3AED] flex items-center justify-center">
                              <Check className="w-3 h-3 text-white" aria-hidden />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
                  <h3 className="font-semibold text-(--app-text) mb-1">Datos locales</h3>
                  <p className="text-sm text-(--app-text)/70 mb-3">
                    Todo (perfil, canales, mensajes) se guarda sólo en este navegador. Puedes
                    restablecer la demo a su estado original.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('¿Restablecer todos los datos de la demo?')) {
                        actions.resetAll();
                        onClose();
                      }
                    }}
                    className="px-3 py-2 rounded-lg bg-[#F04452]/15 border border-[#F04452]/40 text-[#ff8a8d] text-sm hover:bg-[#F04452]/25 flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden /> Restablecer demo
                  </button>
                </section>
              </div>
            )}

            {category === 2 && <NotificationsSection />}
            {category === 3 && (
              <Section
                title="Privacidad"
                text="Los datos nunca salen de tu navegador: no hay servidor ni analítica. Puedes borrarlos desde Apariencia → Datos locales."
              />
            )}

            {category === 4 && (
              <section className="max-w-2xl bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
                <h3 className="font-semibold text-(--app-text) mb-3">Atajos de teclado</h3>
                <ul className="space-y-2">
                  {shortcuts.map((s) => (
                    <li key={s.action} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-(--app-text)/80">{s.action}</span>
                      <span className="flex gap-1">
                        {s.keys.map((k) => (
                          <kbd
                            key={k}
                            className="px-2 py-0.5 rounded bg-(--app-bg-1) border border-white/15 text-xs font-sans text-(--app-text)/80"
                          >
                            {k}
                          </kbd>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {category === 6 && (
              <section className="max-w-2xl space-y-3">
                {notice && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg bg-[#A3F51E]/10 border border-[#A3F51E]/30 px-3 py-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#A3F51E] flex-shrink-0 mt-0.5" aria-hidden />
                    <p className="text-xs text-(--app-text)/85 leading-relaxed flex-1">{notice}</p>
                    <button
                      type="button"
                      onClick={() => setNotice(null)}
                      className="text-(--app-text)/50 hover:text-(--app-text) text-xs"
                      aria-label="Descartar aviso"
                    >
                      ✕
                    </button>
                  </div>
                )}
                <div className="bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
                  <h3 className="font-semibold text-(--app-text) mb-1">Tu cuenta</h3>
                  {account ? (
                    <>
                      <p className="text-sm text-(--app-text)/80 mb-1">
                        Sesión iniciada como <strong className="text-(--app-text)">{account.displayName}</strong>
                      </p>
                      <p className="text-xs text-(--app-text)/55 mb-4">
                        {account.email} · @{account.handle}
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          // Cerrar en segundo plano y limpiar la UI de inmediato:
                          // si la red tarda, el usuario no ve un botón colgado.
                          setSigningOut(true);
                          const remote = await signOut();
                          setSigningOut(false);
                          onSignedOut?.();
                          setNotice(
                            remote
                              ? 'Sesión cerrada. Ya no queda nada guardado en este navegador.'
                              : 'Se borró la sesión de este navegador. El servidor no confirmó el cierre; vuelve a intentarlo cuando tengas conexión.',
                          );
                          onClose();
                        }}
                        disabled={signingOut}
                        className="px-3 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-[#F04452]/15 hover:text-[#F04452] transition-colors disabled:opacity-50 disabled:pointer-events-none"
                      >
                        {signingOut ? 'Cerrando…' : 'Cerrar sesión'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          // Borra todo rastro local sin depender del servidor.
                          clearLocalSession();
                          onSignedOut?.();
                          setNotice('Se borraron las credenciales guardadas de este navegador.');
                          onClose();
                        }}
                        className="ml-2 px-3 py-2 rounded-lg bg-transparent border border-white/15 text-sm text-(--app-text)/70 hover:text-(--app-text) hover:border-white/30 transition-colors"
                      >
                        Borrar datos de cuenta
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-(--app-text)/75 leading-relaxed mb-4">
                        {isBackendConfigured()
                          ? 'Conecta tu cuenta para sincronizar mensajes entre dispositivos y aparecer con tu rango en la búsqueda de grupo.'
                          : 'Ahora mismo todo vive en este navegador: sin servidor no hay cuentas ni contraseñas. Cuando RYVAK tenga su backend podrás entrar con Discord y tus mensajes viajarán contigo.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenAuth?.()}
                        className="px-3 py-2 rounded-lg bg-[#7C3AED] text-white text-sm font-semibold hover:bg-[#6B2ED6] transition-colors"
                      >
                        {isBackendConfigured() ? 'Iniciar sesión' : 'Ver opciones de cuenta'}
                      </button>
                    </>
                  )}
                </div>

                <BackendStatusCard />

                <div className="bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
                  <h3 className="font-semibold text-(--app-text) mb-2">Cómo conectar tu Supabase</h3>
                  <ol className="text-xs text-(--app-text)/70 space-y-1.5 list-decimal list-inside leading-relaxed">
                    <li>Crea un proyecto en supabase.com (el plan gratuito sirve).</li>
                    <li>Abre el SQL Editor y ejecuta el archivo <code className="px-1 rounded bg-(--app-bg-1)">supabase/schema.sql</code> del repositorio.</li>
                    <li>En Authentication → Providers, activa Discord y, si quieres, Email. Google no se usa.</li>
                    <li>Copia <code className="px-1 rounded bg-(--app-bg-1)">Project URL</code> y la llave <code className="px-1 rounded bg-(--app-bg-1)">anon</code> en un archivo <code className="px-1 rounded bg-(--app-bg-1)">.env</code>.</li>
                    <li>Reinicia el servidor. El estado de arriba cambiará a conectado.</li>
                  </ol>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, text }: { title: string; text: string }) {
  return (
    <section className="max-w-2xl bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
      <h3 className="font-semibold text-(--app-text) mb-2">{title}</h3>
      <p className="text-sm text-(--app-text)/75 leading-relaxed">{text}</p>
    </section>
  );
}

/**
 * Estado real de la sincronización.
 *
 * Antes esto decía "los mensajes se envían al servidor" con solo mirar si
 * había variables de entorno, que es cierto y a la vez inútil: había backend
 * configurado y la base seguía vacía porque nadie escribía en ella. Ahora se
 * muestra lo que de verdad ha pasado en esta sesión.
 */
function BackendStatusCard() {
  const [status, setStatus] = useState(getSyncState());
  useEffect(() => subscribeSync(() => setStatus(getSyncState())), []);

  const configured = isBackendConfigured();
  const saving = status.state === 'ready';
  const dot = !configured
    ? 'bg-[#F5B324]'
    : status.state === 'error'
      ? 'bg-[#F04452]'
      : saving
        ? 'bg-[#A3F51E]'
        : 'bg-[#F5B324]';

  const title = !configured
    ? 'Modo local (sin servidor configurado)'
    : status.state === 'error'
      ? 'Hay backend, pero la última escritura falló'
      : saving
        ? 'Guardando en Supabase'
        : status.state === 'syncing'
          ? 'Sincronizando con Supabase…'
          : 'Backend listo, sin sesión activa';

  const detail = !configured
    ? 'Todo se guarda solo en este dispositivo. Nada sale del navegador.'
    : status.state === 'error'
      ? `Tus cambios no se están guardando en la nube: ${status.detail ?? 'error desconocido'}`
      : saving
        ? 'Lo que envías se escribe en la base de datos y no se pierde al cerrar el navegador.'
        : 'Inicia sesión para que tus mensajes se guarden en la base de datos.';

  return (
    <div className="bg-(--app-bg-2) rounded-xl p-5 border border-white/10">
      <h3 className="font-semibold text-(--app-text) mb-2">Estado del backend</h3>
      <div className="flex items-center gap-2 mb-2">
        <span className={`w-2 h-2 rounded-full ${dot}`} aria-hidden />
        <span className="text-sm text-(--app-text)">{title}</span>
      </div>
      <p className="text-xs text-(--app-text)/60 leading-relaxed">{detail}</p>
    </div>
  );
}
