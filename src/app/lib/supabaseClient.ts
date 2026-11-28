/**
 * Cliente de Supabase, opcional y en diferido.
 *
 * Reglas de diseño:
 *  - La app NUNCA falla si no hay backend configurado: modo local.
 *  - El SDK se importa dinámicamente solo cuando alguien inicia sesión o
 *    cuando hay variables de entorno. Así el arranque local sigue liviano.
 *  - Ninguna llave secreta vive aquí: solo la `publishable`/`anon`, que es
 *    pública por diseño y está protegida por RLS.
 *
 * Variables (Vite las inyecta en build):
 *   VITE_SUPABASE_URL
 *   VITE_SUPABASE_ANON_KEY
 */

export interface BackendConfig {
  url: string;
  anonKey: string;
}

/**
 * Crea el cliente ya tipado con el esquema abierto.
 *
 * Sin genérico de base de datos: el SDK usa `any` para las tablas. Los tipos
 * de cada fila (`MessageRow`, `VoiceSignalRow`, …) están declarados a mano en
 * `backend.ts` y se aplican con `as`, que es donde de verdad importa. Pasar un
 * esquema parcial aquí hace que el SDK infiera `never` y rechace los insert.
 */
async function build() {
  const config = readBackendConfig()!;
  const mod = await import('@supabase/supabase-js');
  return mod.createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // Mismo valor que STORAGE_KEY en backend.ts.
      storageKey: 'ryvak-auth',
    },
    realtime: {
      // Menos latido = menos CPU en reposo.
      params: { eventsPerSecond: 5 },
    },
    global: {
      headers: { 'x-application-name': 'ryvak' },
    },
  });
}

export type SupabaseClient = Awaited<ReturnType<typeof build>>;

let client: SupabaseClient | null = null;
let loading: Promise<SupabaseClient | null> | null = null;

/** Configuración desde el entorno de Vite. `null` = modo local. */
export function readBackendConfig(): BackendConfig | null {
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  const url = env.VITE_SUPABASE_URL?.trim();
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return null;
  return { url, anonKey };
}

export function isBackendConfigured(): boolean {
  return readBackendConfig() !== null;
}

/**
 * Devuelve el cliente compartido, cargando el SDK en diferido.
 * Resuelve `null` si no hay configuración o si la red lo impide.
 */
export async function getClient(): Promise<SupabaseClient | null> {
  // La configuración manda: si el entorno dice que no hay backend, no se
  // devuelve un cliente cacheado de una configuración anterior.
  if (!readBackendConfig()) return null;
  if (client) return client;

  if (!loading) {
    loading = (async () => {
      try {
        client = await build();
        return client;
      } catch {
        return null;
      }
    })();
  }
  return loading;
}

/** Solo para pruebas y para el cierre de sesión: descarta el cliente cacheado. */
export function resetClientForTests(): void {
  client = null;
  loading = null;
}
