/**
 * Adjuntos: subir, enlazar y mostrar.
 *
 * Decisiones que importan para la cuota gratuita de Supabase (1 GB):
 *
 *  - Las imágenes se **recomprimen en el navegador** antes de subir. Una foto
 *    de móvil son 4-6 MB y en un chat se ve a 400 px: se manda a 1600 px de
 *    ancho y WebP. Suele quedar en 100-300 KB, veinte veces menos.
 *  - El bucket es **privado**. El enlace de vista previa es firmado y caduca:
 *    un enlace filtrado no sirve fuera de la app.
 *  - Hay límite de tamaño y de tipos. Sin límite, el primer vídeo de 200 MB
 *    deja la cuenta sin espacio para todos.
 */
import { getClient } from './supabaseClient';

const BUCKET = 'attachments';
export const MAX_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1600;
const IMAGE_QUALITY = 0.82;

export interface UploadedAttachment {
  path: string;
  name: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
}

export type AttachmentResult = { ok: true; data: UploadedAttachment } | { ok: false; error: string };

export function isImage(mime: string): boolean {
  return mime.startsWith('image/');
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Recomprime una imagen en el navegador.
 *
 * Devuelve el archivo original si algo falla: es mejor subir algo pesado que
 * perder la imagen por un fallo del canvas (pasa con algunos HEIC).
 */
async function compressImage(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, width: bitmap.width, height: bitmap.height };
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/webp', IMAGE_QUALITY);
    });
    if (!blob) return { blob: file, width, height };
    // Si el "optimizado" pesa más que el original (pasa con PNG pequeños),
    // se queda el original.
    return blob.size < file.size ? { blob, width, height } : { blob: file, width: bitmap.width, height: bitmap.height };
  } catch {
    return { blob: file, width: 0, height: 0 };
  }
}

/**
 * Sube un archivo a Storage y devuelve su ruta.
 *
 * La ruta empieza por la conversación: así el objeto queda agrupado y una
 * limpieza futura por conversación es una sola operación de prefijo.
 */
export async function uploadAttachment(input: {
  file: File;
  conversationId: string;
}): Promise<AttachmentResult> {
  const { file, conversationId } = input;

  if (file.size > MAX_BYTES) {
    return { ok: false, error: `El archivo pesa ${humanSize(file.size)}; el máximo es ${humanSize(MAX_BYTES)}` };
  }

  const client = await getClient();
  if (!client) return { ok: false, error: 'Sin servidor configurado' };

  let body: Blob = file;
  let width: number | null = null;
  let height: number | null = null;
  let mime = file.type || 'application/octet-stream';
  let ext = (file.name.split('.').pop() ?? 'bin').toLowerCase();

  if (isImage(mime)) {
    const compressed = await compressImage(file);
    body = compressed.blob;
    if (compressed.width) {
      width = compressed.width;
      height = compressed.height;
    }
    // Recompuesto como WebP: el nombre tiene que mentir menos que la extensión.
    if (compressed.blob.type === 'image/webp') {
      mime = 'image/webp';
      ext = 'webp';
    }
  }

  const safeId = crypto.randomUUID();
  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 40) || 'archivo';
  const path = `${conversationId}/${safeId}-${baseName}.${ext}`;

  const upload = await client.storage.from(BUCKET).upload(path, body, {
    contentType: mime,
    upsert: false,
  });
  if (upload.error) return { ok: false, error: upload.error.message };

  return {
    ok: true,
    data: { path, name: file.name, mime, size: body.size, width, height },
  };
}

/** Enlaza un archivo ya subido con su mensaje. */
export async function linkAttachment(messageId: string, file: UploadedAttachment): Promise<boolean> {
  const client = await getClient();
  if (!client) return false;
  const { error } = await client.from('nx_attachments').insert({
    message_id: messageId,
    path: file.path,
    name: file.name,
    mime: file.mime,
    size_bytes: file.size,
    width: file.width,
    height: file.height,
  });
  return !error;
}

export interface RemoteAttachment extends UploadedAttachment {
  id: string;
  messageId: string;
}

/** Adjuntos de un mensaje. */
export async function fetchAttachments(messageIds: string[]): Promise<RemoteAttachment[]> {
  if (messageIds.length === 0) return [];
  const client = await getClient();
  if (!client) return [];
  const { data, error } = await client
    .from('nx_attachments')
    .select('id, message_id, path, name, mime, size_bytes, width, height')
    .in('message_id', messageIds);
  if (error) return [];
  return (data ?? []).map((row) => ({
    id: String(row.id),
    messageId: String(row.message_id),
    path: String(row.path),
    name: String(row.name),
    mime: String(row.mime),
    size: Number(row.size_bytes),
    width: (row.width as number | null) ?? null,
    height: (row.height as number | null) ?? null,
  }));
}

/**
 * Enlace firmado para ver o descargar.
 *
 * El bucket es privado a propósito: sin firma, cualquiera con la URL vería las
 * imágenes de todo el mundo. La firma caduca en una hora, que sobra para una
 * sesión de chat y corta el valor de un enlace filtrado.
 */
export async function signedUrl(path: string): Promise<string | null> {
  const client = await getClient();
  if (!client) return null;
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) return null;
  return data?.signedUrl ?? null;
}

export { humanSize };
