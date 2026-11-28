import { AvatarDecoration } from './AvatarDecoration';

interface AvatarProps {
  initials: string;
  name: string;
  size?: number;
  status?: 'online' | 'idle' | 'offline';
  image?: string | null;
  /** Muestra el marco de dragón (decoración premium). */
  decorated?: boolean;
  className?: string;
}

const statusColors = {
  online: '#A3F51E',
  idle: '#F5B324',
  offline: '#6B6B78',
} as const;

const statusLabel = {
  online: 'en línea',
  idle: 'inactivo',
  offline: 'desconectado',
} as const;

/**
 * Avatar accesible: la imagen/letras llevan `alt`/rol descriptivos y el
 * indicador de estado se anuncia con texto para lectores de pantalla.
 */
export function Avatar({
  initials,
  name,
  size = 40,
  status,
  image,
  decorated = true,
  className = '',
}: AvatarProps) {
  const dotSize = Math.max(10, Math.round(size * 0.3));
  const border = Math.max(2, Math.round(size * 0.06));

  return (
    <div className={`relative flex-shrink-0 ${className}`} style={{ width: size, height: size }}>
      <div
        className="w-full h-full rounded-full bg-gradient-to-br from-[#7C3AED] to-[#A3F51E] flex items-center justify-center font-semibold text-white overflow-hidden select-none"
        style={{ fontSize: Math.max(10, Math.round(size * 0.36)) }}
      >
        {image ? (
          <img src={image} alt={`Avatar de ${name}`} className="w-full h-full object-cover" />
        ) : (
          <span aria-hidden>{initials}</span>
        )}
      </div>
      {decorated && <AvatarDecoration size={size} />}
      {status && (
        <>
          <span
            aria-hidden
            className="absolute bottom-0 right-0 rounded-full"
            style={{
              width: dotSize,
              height: dotSize,
              backgroundColor: statusColors[status],
              border: `${border}px solid var(--app-bg-2)`,
              boxShadow: status === 'offline' ? undefined : `0 0 8px ${statusColors[status]}80`,
            }}
          />
          <span className="sr-only">{statusLabel[status]}</span>
        </>
      )}
    </div>
  );
}
