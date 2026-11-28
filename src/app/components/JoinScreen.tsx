import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Loader2, LogIn, Users } from 'lucide-react';
import { previewInvite, redeemInvite, type InvitePreview } from '../lib/backend';
import { reloadSpaces } from '../lib/sync';
import { isBackendConfigured } from '../lib/supabaseClient';
import { LogoMark } from './brand/Logo';

interface JoinScreenProps {
  code: string;
  /** Se llama cuando ya eres miembro y la app puede navegar. */
  onJoined: () => void;
}

/**
 * Canje de una invitación, **en dos pasos**.
 *
 * Antes entraba directo: pulsabas el enlace y ya estabas dentro de un servidor
 * que no habías visto. Eso es un problema de consentimiento, no solo de
 * diseño — te meten en un sitio sin enseñarte qué es.
 *
 * Ahora:
 *   1. Se pide la vista previa (nombre, icono, descripción, cuántos son). Esto
 *      **no gasta el uso** de la invitación: mirar no es entrar.
 *   2. La persona pulsa "Unirme" (o "Entrar", si ya era miembro) y ahí se
 *      canjea.
 *
 * Si la vista previa falla, se cae al comportamiento anterior: intentar el
 * canje directo. Preferimos que se pueda entrar a que un fallo de lectura deje
 * a alguien fuera.
 */
export function JoinScreen({ code, onJoined }: JoinScreenProps) {
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;

    if (!isBackendConfigured()) {
      setError('Esta versión no tiene servidor configurado, así que no puede unirse a nada.');
      setLoading(false);
      return;
    }

    void previewInvite(code).then((result) => {
      if (result.ok) setPreview(result.data);
      else setError(result.error);
      setLoading(false);
    });
  }, [code]);

  const join = async () => {
    setJoining(true);
    setError(null);
    const result = await redeemInvite(code);
    if (!result.ok) {
      setError(result.error);
      setJoining(false);
      return;
    }
    await reloadSpaces();
    setDone(true);
    setJoining(false);
    // Un respiro para leer el mensaje antes de saltar.
    window.setTimeout(onJoined, 700);
  };

  return (
    <div className="size-full min-h-dvh bg-(--app-bg-1) flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-5">
          <LogoMark size={40} alt="RYVAK" />
        </div>

        {loading && (
          <div className="rounded-2xl border border-white/10 bg-(--app-bg-2) p-8 text-center" role="status">
            <Loader2 className="w-7 h-7 mx-auto mb-3 text-[#9D6BFF] animate-spin" aria-hidden />
            <p className="text-sm text-(--app-text)/70">Comprobando la invitación…</p>
          </div>
        )}

        {!loading && error && !preview && (
          <div className="rounded-2xl border border-white/10 bg-(--app-bg-2) p-6 text-center" role="alert">
            <span className="mx-auto mb-4 w-10 h-10 rounded-full bg-[#F04452]/15 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-[#F04452]" aria-hidden />
            </span>
            <h1 className="font-display font-bold text-lg text-(--app-text) mb-2">No se pudo entrar</h1>
            <p className="text-sm text-(--app-text)/70 mb-1">{error}</p>
            <p className="text-[11px] text-(--app-text)/45 font-mono tracking-widest mt-3">{code}</p>
            <a
              href="#/"
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6B2ED6] text-white text-sm font-semibold transition-colors"
            >
              Ir al inicio
            </a>
          </div>
        )}

        {preview && (
          <div className="rounded-2xl border border-white/10 bg-(--app-bg-2) overflow-hidden">
            {/* Franja del color del servidor: identifica sin ocupar espacio. */}
            <div className="h-16" style={{ background: `linear-gradient(135deg, ${preview.accent}33, transparent)` }} />

            <div className="px-6 pb-6 -mt-8">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold text-white shadow-lg border-4 border-(--app-bg-2)"
                style={{ backgroundColor: preview.accent }}
                aria-hidden
              >
                {preview.icon.slice(0, 2).toUpperCase()}
              </div>

              <h1 className="font-display font-bold text-xl text-(--app-text) mt-3 break-words">
                {preview.name}
              </h1>

              <p className="flex items-center gap-1.5 text-xs text-(--app-text)/60 mt-1">
                <Users className="w-3.5 h-3.5" aria-hidden />
                {/* El texto del contador: "1 miembro" no debe decir "1 miembros". */}
                {preview.memberCount === 0
                  ? 'Todavía no hay nadie dentro'
                  : `${preview.memberCount} ${preview.memberCount === 1 ? 'miembro' : 'miembros'}`}
              </p>

              {preview.description && (
                <p className="text-sm text-(--app-text)/75 mt-3 whitespace-pre-line break-words">
                  {preview.description}
                </p>
              )}

              {error && (
                <p role="alert" className="mt-3 text-sm text-[#F04452]">
                  {error}
                </p>
              )}

              {done ? (
                <p className="mt-5 flex items-center gap-2 text-sm text-[#A3F51E]" role="status">
                  <Check className="w-4 h-4" aria-hidden /> ¡Dentro! Entrando…
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => void join()}
                  disabled={joining}
                  className="mt-5 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6B2ED6] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
                >
                  {joining ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                  ) : (
                    <LogIn className="w-4 h-4" aria-hidden />
                  )}
                  {joining ? 'Entrando…' : preview.isMember ? 'Entrar al servidor' : 'Unirme al servidor'}
                </button>
              )}

              <p className="text-[11px] text-(--app-text)/40 font-mono tracking-widest mt-4 text-center">
                {code}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
