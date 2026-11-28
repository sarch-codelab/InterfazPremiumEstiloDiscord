import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Flag,
  Link2,
  Lock,
  Shield,
  ShieldCheck,
  UserX,
} from 'lucide-react';
import { socialActions, useSocialState } from '../../store/social';
import {
  DM_POLICY_LABEL,
  REPORT_REASON_LABEL,
  type DmPolicy,
  type ReportReason,
} from '../../types/social';

/**
 * Centro de seguridad.
 *
 * El posicionamiento es explícito: protecciones activadas de fábrica,
 * control de DMs, aviso de enlaces y reportes. No es un extra: en un
 * producto con menores es el argumento de compra para padres y ligas.
 */
export function SafetyView() {
  const social = useSocialState();
  const { safety } = social;
  const [domain, setDomain] = useState('');
  const [reportOpen, setReportOpen] = useState(false);

  const blockedCount = social.blockedDomains.length;
  const activeProtections = [
    safety.dmPolicy !== 'everyone',
    safety.warnLinks,
    safety.blurUnknownMedia,
    safety.hidePresence,
    safety.minor,
  ].filter(Boolean).length;

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-(--app-bg-1)">
      <header className="h-12 px-4 flex items-center justify-between border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#A3F51E]" aria-hidden />
          <h1 className="font-display font-bold text-(--app-text) text-sm md:text-base tracking-tight">Seguridad</h1>
        </div>
        <span className="px-2 py-1 rounded-md bg-[#A3F51E]/15 text-[#A3F51E] text-[10px] font-bold">
          {activeProtections}/5 activas
        </span>
      </header>

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="max-w-2xl mx-auto px-3 md:px-6 py-4 space-y-4">
          {/* Modo menor */}
          <section className="rounded-xl bg-gradient-to-br from-[#A3F51E]/10 to-transparent border border-[#A3F51E]/25 p-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#A3F51E] flex-shrink-0 mt-0.5" aria-hidden />
              <div className="flex-1">
                <h2 className="font-bold text-sm text-(--app-text) mb-1">Cuenta protegida</h2>
                <p className="text-xs text-(--app-text)/70 leading-relaxed mb-3">
                  Si la cuenta es de un menor de edad, activa esto: se bloquean los DMs de
                  desconocidos, se oculta la presencia y las imágenes de gente que no conoces
                  aparecen difuminadas.
                </p>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-sm text-(--app-text) font-medium">Soy menor de edad</span>
                  <input
                    type="checkbox"
                    checked={safety.minor}
                    onChange={(e) => socialActions.setMinor(e.target.checked)}
                    className="w-5 h-5 accent-[#A3F51E]"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Quién puede escribirme */}
          <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
            <div className="flex items-center gap-2 mb-1">
              <Lock className="w-4 h-4 text-(--app-text)/70" aria-hidden />
              <h2 className="font-bold text-sm text-(--app-text)">¿Quién puede enviarte mensajes directos?</h2>
            </div>
            <p className="text-xs text-(--app-text)/60 mb-3">
              Por defecto, solo amigos. Es la diferencia con una app que deja el paso abierto a cualquiera.
            </p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Política de mensajes directos">
              {(Object.keys(DM_POLICY_LABEL) as DmPolicy[]).map((policy) => (
                <button
                  key={policy}
                  type="button"
                  role="radio"
                  aria-checked={safety.dmPolicy === policy}
                  onClick={() => socialActions.setDmPolicy(policy)}
                  className={`px-2 py-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                    safety.dmPolicy === policy
                      ? 'bg-[#A3F51E]/20 border-[#A3F51E]/50 text-[#A3F51E]'
                      : 'bg-(--app-bg-1) border-white/10 text-(--app-text)/65 hover:text-(--app-text)'
                  }`}
                >
                  {DM_POLICY_LABEL[policy]}
                </button>
              ))}
            </div>
          </section>

          {/* Interruptores */}
          <section className="rounded-xl bg-(--app-bg-2) border border-white/10 divide-y divide-white/5">
            <ToggleRow
              icon={Link2}
              title="Avisar de enlaces sospechosos"
              description="Se revisa cada enlace antes de que lo abras. Nunca se abre nada solo."
              checked={safety.warnLinks}
              onChange={(v) => socialActions.updateSafety({ warnLinks: v })}
            />
            <ToggleRow
              icon={EyeOff}
              title="Difuminar imágenes de desconocidos"
              description="Evita contenido inesperado en canales públicos."
              checked={safety.blurUnknownMedia}
              onChange={(v) => socialActions.updateSafety({ blurUnknownMedia: v })}
            />
            <ToggleRow
              icon={UserX}
              title="Ocultar mi estado a desconocidos"
              description="Solo tus amigos verán si estás en línea o jugando."
              checked={safety.hidePresence}
              onChange={(v) => socialActions.updateSafety({ hidePresence: v })}
            />
          </section>

          {/* Dominios bloqueados */}
          <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4 text-[#F5B324]" aria-hidden />
              <h2 className="font-bold text-sm text-(--app-text)">Dominios bloqueados</h2>
              <span className="ml-auto text-[10px] text-(--app-text)/50">{blockedCount}</span>
            </div>
            <p className="text-xs text-(--app-text)/60 mb-3">
              Enlaces que la comunidad ya reportó como estafa. Se avisan en el chat antes del clic.
            </p>
            <div className="flex gap-2 mb-2">
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && domain.trim()) {
                    socialActions.addBlockedDomain(domain);
                    setDomain('');
                  }
                }}
                placeholder="dominio-sospechoso.com"
                aria-label="Dominio a bloquear"
                className="flex-1 px-3 py-2 rounded-lg bg-(--app-bg-1) border border-white/10 text-sm text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#7C3AED]/60"
              />
              <button
                type="button"
                onClick={() => {
                  socialActions.addBlockedDomain(domain);
                  setDomain('');
                }}
                disabled={!domain.trim()}
                className="px-3 py-2 rounded-lg bg-(--app-bg-3) text-(--app-text) text-sm font-medium hover:bg-(--app-bg-4) disabled:opacity-40 disabled:pointer-events-none"
              >
                Añadir
              </button>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {social.blockedDomains.slice(0, 12).map((d) => (
                <li key={d} className="px-2 py-1 rounded-md bg-[#F04452]/10 text-[10px] text-[#F04452] font-mono">
                  {d}
                </li>
              ))}
            </ul>
          </section>

          {/* Reportes */}
          <section className="rounded-xl bg-(--app-bg-2) border border-white/10 p-4">
            <div className="flex items-center gap-2 mb-1">
              <Flag className="w-4 h-4 text-[#F04452]" aria-hidden />
              <h2 className="font-bold text-sm text-(--app-text)">Reportes</h2>
            </div>
            <p className="text-xs text-(--app-text)/60 mb-3">
              Un reporte queda registrado con fecha y estado. Nadie lo ve salvo tú y el equipo de moderación.
            </p>

            <button
              type="button"
              onClick={() => setReportOpen((v) => !v)}
              className="w-full px-3 py-2 rounded-lg bg-[#F04452]/10 text-[#F04452] text-xs font-semibold hover:bg-[#F04452]/20 transition-colors"
            >
              {reportOpen ? 'Cancelar reporte' : 'Hacer un reporte'}
            </button>

            {reportOpen && <ReportForm onDone={() => setReportOpen(false)} />}

            {social.reports.length > 0 && (
              <ul className="mt-3 space-y-1.5">
                {social.reports.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-(--app-bg-1)">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#A3F51E] flex-shrink-0" aria-hidden />
                    <span className="text-xs text-(--app-text) truncate flex-1">{r.targetName}</span>
                    <span className="text-[10px] text-(--app-text)/50">{REPORT_REASON_LABEL[r.reason]}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="text-[11px] text-(--app-text)/40 leading-relaxed px-1 pb-6">
            Ninguna plataforma resuelve la moderación de voz automáticamente. Aquí los canales de
            voz tienen un botón de reporte, y las cuentas menores no pueden ser añadidas a
            servidores sin verificación.
          </p>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
}: {
  icon: typeof Shield;
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 p-3.5 cursor-pointer hover:bg-(--app-bg-3)/40 transition-colors">
      <Icon className="w-4 h-4 text-(--app-text)/60 flex-shrink-0 mt-0.5" aria-hidden />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-(--app-text)">{title}</span>
        <span className="block text-xs text-(--app-text)/60 mt-0.5 leading-relaxed">{description}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-5 h-5 accent-[#A3F51E] flex-shrink-0 mt-0.5"
      />
    </label>
  );
}

function ReportForm({ onDone }: { onDone: () => void }) {
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState<ReportReason>('scam');
  const [details, setDetails] = useState('');

  const submit = () => {
    if (!target.trim()) return;
    socialActions.addReport({ targetName: target.trim(), reason, details: details.trim() });
    setTarget('');
    setDetails('');
    onDone();
  };

  return (
    <div className="mt-3 space-y-2 rounded-lg bg-(--app-bg-1) border border-white/10 p-3">
      <input
        value={target}
        onChange={(e) => setTarget(e.target.value)}
        placeholder="Nombre del usuario o mensaje"
        aria-label="Usuario reportado"
        className="w-full px-2.5 py-2 rounded-md bg-(--app-bg-2) border border-white/10 text-xs text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#F04452]/60"
      />
      <select
        value={reason}
        onChange={(e) => setReason(e.target.value as ReportReason)}
        aria-label="Motivo"
        className="w-full px-2.5 py-2 rounded-md bg-(--app-bg-2) border border-white/10 text-xs text-(--app-text) focus:outline-none focus:border-[#F04452]/60"
      >
        {(Object.keys(REPORT_REASON_LABEL) as ReportReason[]).map((r) => (
          <option key={r} value={r}>
            {REPORT_REASON_LABEL[r]}
          </option>
        ))}
      </select>
      <textarea
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        rows={2}
        placeholder="Qué pasó (opcional)"
        aria-label="Detalles"
        className="w-full px-2.5 py-2 rounded-md bg-(--app-bg-2) border border-white/10 text-xs text-(--app-text) placeholder:text-(--app-text)/40 focus:outline-none focus:border-[#F04452]/60 resize-none"
      />
      <button
        type="button"
        onClick={submit}
        disabled={!target.trim()}
        className="w-full px-3 py-2 rounded-md bg-[#F04452] text-white text-xs font-semibold hover:bg-[#D93A47] disabled:opacity-40 disabled:pointer-events-none"
      >
        Enviar reporte
      </button>
    </div>
  );
}
