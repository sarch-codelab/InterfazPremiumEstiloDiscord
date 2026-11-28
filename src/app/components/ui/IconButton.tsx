import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Nombre accesible obligatorio: el botón solo contiene un icono. */
  label: string;
  children: ReactNode;
  active?: boolean;
  tone?: 'default' | 'danger' | 'success' | 'brand';
  size?: 'sm' | 'md';
}

const tones: Record<NonNullable<IconButtonProps['tone']>, string> = {
  default: 'text-(--app-text)/60 hover:text-(--app-text)',
  danger: 'text-[#F04452] hover:text-[#ff6b6e]',
  success: 'text-[#A3F51E] hover:text-[#4ade80]',
  brand: 'text-[#9D6BFF] hover:text-[#B794FF]',
};

/** Botón de icono con área táctil cómoda y nombre accesible. */
export function IconButton({
  label,
  children,
  active = false,
  tone = 'default',
  size = 'md',
  className = '',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`inline-flex items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-1 focus-visible:ring-offset-(--app-bg-1) hover:bg-(--app-bg-3)/60 disabled:opacity-40 disabled:pointer-events-none ${
        size === 'sm' ? 'h-7 w-7' : 'h-9 w-9'
      } ${active ? 'text-[#9D6BFF]' : tones[tone]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
