/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** SFU: relé de señalización para salas grandes. Opcional. */
  readonly VITE_SFU_URL?: string;
  /** TURN propio: hace posible la malla en móvil y NAT simétrico. */
  readonly VITE_TURN_URL?: string;
  readonly VITE_TURN_USERNAME?: string;
  readonly VITE_TURN_CREDENTIAL?: string;
  /**
   * Endpoint que devuelve un array de `iceServers` (Open Relay y similares).
   * Es la vía sin IP ni certificado: el proveedor pone el TURN y el TLS.
   */
  readonly VITE_TURN_API_URL?: string;
}

/** Identificador del build actual, incrustado por `vite.config.ts`. */
declare const __BUILD_ID__: string;

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
