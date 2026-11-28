import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * El fallo que dejó a la cuenta de Discord sin espacio.
 *
 * En producción `nx_spaces` tenía políticas de SELECT, UPDATE y DELETE **pero
 * ninguna de INSERT**: una cuenta nueva no podía crear su espacio, `pullAll`
 * se quedaba callado y la interfaz seguía enseñando el último espacio guardado
 * en el navegador (el de otra persona, público). Y `nx_members_self_insert`
 * solo comprobaba `user_id = auth.uid()`, así que cualquiera podía meterse como
 * miembro de cualquier espacio conociendo su id.
 *
 * Estas pruebas leen el esquema como texto: no hay base de datos en CI, y lo
 * que hay que fijar es que las políticas existan y digan lo que deben.
 */
const schema = readFileSync(resolve(__dirname, '../../../supabase/schema.sql'), 'utf8');

/**
 * Bloque efectivo de una política: la **última** declaración del esquema.
 *
 * El archivo crece por secciones y una misma política puede redefinirse más
 * abajo (es la que manda). Quedarse con la primera daría por buena una versión
 * que ya está sustituida.
 */
function policy(name: string): string {
  const start = schema.lastIndexOf(`create policy ${name} on public.`);
  expect(start, `falta la política ${name}`).toBeGreaterThan(-1);
  const end = schema.indexOf(';', start);
  return schema.slice(start, end + 1);
}

describe('crear espacio', () => {
  it('existe una política de INSERT en nx_spaces', () => {
    const block = policy('nx_spaces_insert');
    expect(block).toMatch(/for insert/i);
    // Siempre a nombre de quien la crea: nadie crea espacios para otro.
    expect(block).toMatch(/with check \(owner_id = auth\.uid\(\)\)/i);
  });

  it('la política de UPDATE no se declara como `for all`', () => {
    // `for all` intenta cubrir también el INSERT y, en producción, dejó la
    // tabla sin ninguna forma de insertar. Tiene que ser solo UPDATE.
    const block = policy('nx_spaces_write');
    expect(block).toMatch(/for update/i);
    expect(block).not.toMatch(/for all/i);
  });
});

describe('unirse a un espacio', () => {
  it('solo el dueño se inserta a mano; los demás entran por el canje', () => {
    const block = policy('nx_members_self_insert');
    expect(block).toMatch(/user_id = auth\.uid\(\)/i);
    // El dueño puede entrar a su propio espacio sin invitación.
    expect(block).toMatch(/nx_is_space_owner\(space_id, auth\.uid\(\)\)/i);
    /*
     * Nadie más. La versión anterior aceptaba «tener una invitación con usos»
     * y eso se podía saltar el descuento: se insertaba uno mismo llamando a la
     * API y una invitación de un uso servía para siempre. Ahora el único
     * camino es `nx_redeem_invite`, que valida y descuenta en una transacción.
     */
    expect(block).not.toMatch(/nx_invites/i);
    expect(schema).toMatch(/function public\.nx_redeem_invite/i);
  });

  it('no cualquiera puede fabricar invitaciones', () => {
    const block = policy('nx_invites_insert');
    expect(block).toMatch(/created_by = auth\.uid\(\)/i);
    // Antes exigía solo ser miembro, y hubo una versión sin ninguna comprobación.
    expect(block).toMatch(/nx_can_manage\(space_id, auth\.uid\(\)\)/i);
  });

  it('el dueño no puede salir de su propio espacio', () => {
    // Si pudiera, el espacio se quedaba sin quien lo administre.
    const block = policy('nx_members_self_delete');
    expect(block).toMatch(/role <> 'owner'/i);
  });

  it('la función de canje da de alta al que entra sin pasar por la política', () => {
    // `nx_redeem_invite` es security definer: la política de arriba no puede
    // cerrarle la puerta al flujo normal de invitación.
    expect(schema).toMatch(/function public\.nx_redeem_invite/i);
    const fn = schema.slice(schema.indexOf('function public.nx_redeem_invite'));
    expect(fn.slice(0, 2000)).toMatch(/security definer/i);
    expect(fn.slice(0, 3000)).toMatch(/insert into public\.nx_members/i);
  });
});
