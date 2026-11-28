/**
 * Perfil: foto, banner, nombre y usuario, guardados de verdad.
 *
 * ## El fallo que arregla
 *
 * `actions.updateProfile` solo cambiaba el estado en memoria. El frontend
 * **nunca escribió en `nx_profiles`**: no había ni una llamada. Consecuencia:
 * subías una foto, se veía, y al recargar volvía a no haber nada. Y por
 * supuesto nadie más la veía jamás.
 *
 * ## Por qué no se guarda la URL
 *
 * El bucket es privado y las URLs se firman con caducidad. Guardar la URL
 * firmada en la base es garantizar una foto rota dentro de una hora. Se guarda
 * la **ruta** (`<uid>/avatar.webp`) y se firma al mostrarla.
 *
 * `avatar_url` puede contener una URL externa (Discord, OAuth). Se distingue
 * por el prefijo: si empieza por `http` es externa y se usa tal cual.
 */
import { getClient } from './supabaseClient';

const BUCKET = 'avatars';
/** Un avatar no necesita más: 512 px sobra para 40 px de UI. */
const AVATAR_EDGE = 512;
/** El banner sí se estira a lo ancho de una tarjeta de perfil. */
const BANNER_EDGE = 1280;
const QUALITY = 0.85;

export interface RemotePeer {
  name: string;
  handle: string;
  image: string | null;
  accent: string | null;
}

export interface RemoteProfile {
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
}

export type UploadSlot = 'avatar' | 'banner';

/**
 * Recomprime una imagen en el navegador.
 *
 * Mismo criterio que en los adjuntos: una foto de móvil son 4-6 MB y aquí se
 * ven a 40 px (avatar) o al ancho de una tarjeta (banner). Enviarlas enteras
 * gasta la cuota sin que se note ninguna diferencia.
 */
async function compress(file: File, maxEdge: number): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/webp', QUALITY),
    );
    // Si "optimizar" engorda el archivo, se manda el original.
    return blob && blob.size < file.size ? blob : file;
  } catch {
    // HEIC y otros formatos que el canvas no sabe leer: se manda tal cual.
    return file;
  }
}

export type ProfileResult<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Sube una imagen y devuelve la ruta para guardar en el perfil.
 *
 * La ruta lleva el id del usuario delante (`<uid>/banner.webp`) porque la
 * política de Storage comprueba esa carpeta: sin eso, cualquiera podría
 * escribir en la de otro.
 */
export async function uploadProfileImage(
  userId: string,
  file: File,
  slot: UploadSlot,
): Promise<ProfileResult<string>> {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'El archivo no es una imagen' };
  if (file.size > 8 * 1024 * 1024) return { ok: false, error: 'La imagen pasa de 8 MB' };

  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };

  const blob = await compress(file, slot === 'avatar' ? AVATAR_EDGE : BANNER_EDGE);
  // Nombre fijo por hueco: no se acumulan archivos viejos en el bucket.
  const path = `${userId}/${slot}.webp`;

  const upload = await client.storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type || 'image/webp',
    upsert: true,
  });
  if (upload.error) return { ok: false, error: upload.error.message };

  // El nombre fijo hace que el CDN siga sirviendo la imagen vieja: se guarda un
  // parámetro de versión para forzar la recarga.
  return { ok: true, data: `${path}?v=${Date.now()}` };
}

/** Guarda el perfil en `nx_profiles`. Devuelve el error tal cual si falla. */
export async function saveProfile(input: {
  userId: string;
  displayName?: string;
  handle?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
}): Promise<ProfileResult<RemoteProfile>> {
  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.displayName !== undefined) patch.display_name = input.displayName;
  if (input.handle !== undefined) patch.handle = input.handle;
  if (input.avatarUrl !== undefined) patch.avatar_url = input.avatarUrl;
  if (input.bannerUrl !== undefined) patch.banner_url = input.bannerUrl;

  const { data, error } = await client
    .from('nx_profiles')
    .update(patch)
    .eq('id', input.userId)
    .select('display_name, handle, avatar_url, banner_url')
    .maybeSingle();

  if (error) {
    // 23505 = handle repetido. Es el error más probable al cambiarlo y merece
    // un mensaje que se entienda, no el texto de Postgres.
    if (error.code === '23505') return { ok: false, error: 'Ese nombre de usuario ya está cogido' };
    return { ok: false, error: error.message };
  }
  if (!data) return { ok: false, error: 'No se encontró tu perfil en el servidor' };

  return {
    ok: true,
    data: {
      displayName: String(data.display_name ?? ''),
      handle: String(data.handle ?? ''),
      avatarUrl: (data.avatar_url as string | null) ?? null,
      bannerUrl: (data.banner_url as string | null) ?? null,
    },
  };
}

/** Lee el perfil remoto. */
export async function fetchProfile(userId: string): Promise<ProfileResult<RemoteProfile>> {
  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };
  const { data, error } = await client
    .from('nx_profiles')
    .select('display_name, handle, avatar_url, banner_url')
    .eq('id', userId)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: 'Sin perfil' };
  return {
    ok: true,
    data: {
      displayName: String(data.display_name ?? ''),
      handle: String(data.handle ?? ''),
      avatarUrl: (data.avatar_url as string | null) ?? null,
      bannerUrl: (data.banner_url as string | null) ?? null,
    },
  };
}

/**
 * Convierte lo guardado en algo que `<img src>` pueda usar.
 *
 * - `http...` → URL externa (Discord, Google), se usa tal cual.
 * - otra cosa → ruta del bucket, se firma.
 * - vacío → `null`.
 */
export async function resolveImageUrl(stored: string | null | undefined): Promise<string | null> {
  const value = stored?.trim();
  if (!value) return null;
  if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:')) {
    return value;
  }

  const client = await getClient();
  if (!client) return null;

  // La ruta puede llevar `?v=<ts>` para saltar la caché.
  const [path, version] = value.split('?');
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) return null;
  // El `v` se conserva: al cambiar la foto el nombre del archivo no cambia y,
  // sin él, el navegador seguiría enseñando la anterior.
  return data?.signedUrl ? (version ? `${data.signedUrl}&${version}` : data.signedUrl) : null;
}

/**
 * Perfiles de quienes comparten espacio contigo, con la foto ya firmada.
 *
 * Hacía falta para que el chat, la lista de miembros y las menciones enseñaran
 * la cara de los demás. Se llama a `nx_space_peers()` y no se lee la tabla:
 * esa función devuelve solo tus compañeros, mientras que leer `nx_profiles`
 * deja que cualquiera con sesión descargue la lista completa de usuarios.
 */
export async function fetchPeers(): Promise<ProfileResult<Record<string, RemotePeer>>> {
  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };

  const { data, error } = await client.rpc('nx_space_peers');
  if (error) return { ok: false, error: error.message };

  const rows = (data ?? []) as {
    id: string;
    display_name: string | null;
    handle: string | null;
    avatar_url: string | null;
    accent: string | null;
  }[];

  // Firmar en paralelo: con 20 compañeros, una detrás de otra son 20 viajes.
  const entries = await Promise.all(
    rows.map(async (row) => {
      const image = await resolveImageUrl(row.avatar_url);
      return [
        row.id,
        {
          name: row.display_name ?? '',
          handle: row.handle ?? '',
          image,
          accent: row.accent ?? null,
        },
      ] as const;
    }),
  );

  return { ok: true, data: Object.fromEntries(entries) };
}
