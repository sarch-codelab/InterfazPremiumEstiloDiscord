import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SettingsOverlay } from './components/SettingsOverlay';

/**
 * El avatar se monta sobre el banner con `-mt-14`. Cuando el campo del enlace
 * se puso **antes** de ese bloque, el avatar subió encima del texto y se comía
 * la ayuda («Sirve el enlace de la imagen…»). Esta prueba fija el orden: el
 * campo va después del bloque del avatar, nunca entre el banner y él.
 */
describe('sección Mi Cuenta', () => {
  it('el enlace del banner va después del avatar, no encima', () => {
    const { container } = render(<SettingsOverlay isOpen onClose={() => undefined} />);

    const bannerLink = container.querySelector('#banner-link');
    expect(bannerLink).not.toBeNull();

    // El contenedor que sube el avatar sobre el banner.
    const avatarRow = Array.from(bannerLink!.closest('section')!.querySelectorAll('div')).find(
      (el) => el.className.includes('-mt-14'),
    );
    expect(avatarRow, 'no se encontró el bloque del avatar').not.toBeNull();

    // DocOrder: avatar primero, enlace después.
    const order = avatarRow!.compareDocumentPosition(bannerLink!);
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('el texto de ayuda no queda debajo del avatar', () => {
    const { container } = render(<SettingsOverlay isOpen onClose={() => undefined} />);
    const help = screen.getByText(/Sirve el enlace de la imagen/i);
    const avatarRow = Array.from(container.querySelectorAll('div')).find((el) =>
      el.className.includes('-mt-14'),
    )!;
    // La ayuda está después del avatar, así que ningún margen negativo la tapa.
    expect(avatarRow.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
