import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Loader2, Users } from 'lucide-react';
import { redeemInvite } from '../lib/backend';
import { reloadSpaces } from '../lib/sync';
import { isBackendConfigured } from '../lib/supabaseClient';
import { LogoMark } from './brand/Logo';

interface JoinScreenProps {
  code: string;
  /** Se llama cuando ya eres miembro y la app puede navegar. */
  onJoined: () => void;
}

type Phase = 'working' | 'done' | 'error';

/**
 * Canje de una invitación.
 *
 * Reglas que sigue:
 *  - Se canjea **una vez**, no en cada render. El `useRef` evita el doble
 *    canje de React en desarrollo, que gastaría dos usos de la invitación.
 *  - Si falla, se dice exactamente por qué (caducada, sin usos, no existe) y
 *    se ofrece el enlace al inicio. Un "algo salió mal" obliga a adivinar.
 *  - Si ya eras miembro, no se gasta un uso: la función de la base lo detecta.
 */
export function JoinScreen({ code, onJoined }: JoinScreenProps) {
  const [phase, setPhase] = useState<Phase>('working');
  const [message, setMessage] = useState<string>('Comprobando la invitación…');
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    if (!isBackendConfigured()) {
      setPhase('error');
      setMessage('Esta versión no tiene servidor configurado, así que no puede unirse a nada.');
      return;
    }

    void (async () => {
      const result = await redeemInvite(code);
      if (!result.ok) {
        setPhase('error');
        setMessage(result.error);
        return;
      }
      await reloadSpaces();
      setPhase('done');
      setMessage('Ya estás dentro.');
      // Un respiro para que se lea el mensaje antes de saltar al canal.
      window.setTimeout(onJoined, 700);
    })();
  }, [code, onJoined]);

  return (
    <div className="size-full min-h-dvh bg-(--app-bg-1) flex items-center justify-center p-6">
      <div className="w-full max-w-sm text-center">
        <div className="flex justify-center mb-6">
          <LogoMark size={48} alt="RYVAK" />
        </div>

        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-white/10 bg-(--app-bg-2) p-6"
        >
          {phase === 'working' && (
            <Loader2 className="w-8 h-8 mx-auto mb-4 text-[#9D6BFF] animate-spin" aria-hidden />
          )}
          {phase === 'done' && (
            <span className="mx-auto mb-4 w-10 h-10 rounded-full bg-[#A3F51E]/15 flex items-center justify-center">
              <Check className="w-5 h-5 text-[#A3F51E]" aria-hidden />
            </span>
          )}
          {phase === 'error' && (
            <span className="mx-auto mb-4 w-10 h-10 rounded-full bg-[#F04452]/15 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-[#F04452]" aria-hidden />
            </span>
          )}

          <h1 className="font-display font-bold text-xl text-(--app-text) mb-2">
            {phase === 'error' ? 'No se pudo entrar' : phase === 'done' ? '¡Dentro!' : 'Uniéndote…'}
          </h1>
          <p className="text-sm text-(--app-text)/70 mb-1">{message}</p>
          <p className="text-[11px] text-(--app-text)/45 font-mono tracking-widest mt-3">{code}</p>

          {phase === 'error' && (
            <a
              href="#/"
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6B2ED6] text-white text-sm font-semibold transition-colors"
            >
              <Users className="w-4 h-4" aria-hidden />
              Ir al inicio
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
