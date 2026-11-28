import { useState } from 'react';
import { AlertTriangle, ExternalLink, ShieldAlert, ShieldCheck } from 'lucide-react';
import { analyzeLinks, type LinkFinding } from '../../store/social';

/**
 * Aviso de enlaces.
 *
 * Se muestra por encima del mensaje cuando contiene una URL. Los dominios
 * conocidos por estafa se marcan en rojo y no se abren sin confirmación
 * explícita; el resto se puede abrir pero con un aviso de por medio.
 */
export function LinkWarning({
  content,
  blockedDomains,
  enabled,
}: {
  content: string;
  blockedDomains: string[];
  enabled: boolean;
}) {
  const [expanded, setExpanded] = useState<LinkFinding | null>(null);
  if (!enabled) return null;

  const findings = analyzeLinks(content, blockedDomains);
  if (findings.length === 0) return null;

  const dangerous = findings.filter((f) => f.verdict !== 'safe');
  const safe = findings.filter((f) => f.verdict === 'safe');

  return (
    <div className="mt-1.5">
      {dangerous.length > 0 && (
        <div className="rounded-lg border border-[#F04452]/40 bg-[#F04452]/8 px-2.5 py-2">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#F04452]">
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden />
            Enlace potencialmente peligroso
          </p>
          <ul className="mt-1 space-y-1">
            {dangerous.map((f) => (
              <li key={f.domain} className="text-[11px] text-(--app-text)/75">
                <span className="font-mono text-(--app-text) break-all">{f.domain}</span>
                <span className="text-(--app-text)/55"> · {f.reasons[0] ?? 'Dominio reportado'}</span>
              </li>
            ))}
          </ul>
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={() => setExpanded(dangerous[0])}
              className="text-[11px] font-semibold text-[#F04452] hover:underline"
            >
              Ver detalles
            </button>
            <span className="text-[11px] text-(--app-text)/45">No se abre nada automáticamente.</span>
          </div>
        </div>
      )}

      {safe.length > 0 && (
        <p className="flex items-center gap-1 text-[11px] text-(--app-text)/50 mt-1">
          <ShieldCheck className="w-3 h-3 text-[#A3F51E]" aria-hidden />
          {safe.length} enlace{safe.length > 1 ? 's' : ''} verificado{safe.length > 1 ? 's' : ''}: sin señales de riesgo
        </p>
      )}

      {expanded && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-label="Detalle del enlace"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl bg-(--app-bg-2) border border-[#F04452]/40 p-4">
            <p className="flex items-center gap-2 font-bold text-sm text-[#F04452] mb-2">
              <AlertTriangle className="w-4 h-4" aria-hidden />
              {expanded.verdict === 'blocked' ? 'Dominio bloqueado' : 'Señales de riesgo'}
            </p>
            <p className="font-mono text-xs text-(--app-text) break-all mb-2">{expanded.url}</p>
            <ul className="space-y-1 mb-4">
              {expanded.reasons.map((r) => (
                <li key={r} className="text-xs text-(--app-text)/75 flex gap-1.5">
                  <span aria-hidden>·</span>
                  {r}
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setExpanded(null)}
                className="flex-1 px-3 py-2 rounded-lg bg-(--app-bg-3) text-sm text-(--app-text) hover:bg-(--app-bg-4)"
              >
                Cerrar
              </button>
              {expanded.verdict === 'suspicious' && (
                <a
                  href={expanded.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#F04452] text-white text-sm font-semibold hover:bg-[#D93A47]"
                >
                  Abrir igual
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden />
                </a>
              )}
            </div>
            {expanded.verdict === 'blocked' && (
              <p className="mt-2 text-[11px] text-(--app-text)/50">
                Este dominio está en la lista de la comunidad. Si crees que es un error, repórtalo.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
