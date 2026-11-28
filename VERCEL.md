# Desplegar en Vercel

La app es 100 % estática después del build: la landing en `/`, la app en
`/app/`. Vercel solo necesita construirla y servirla.

---

## 1. Lo que ya está listo en el repo

| Archivo | Para qué |
| --- | --- |
| `vercel.json` | Build, salida, rutas, caché y cabeceras |
| `scripts/postbuild-landing.mjs` | Deja la landing en la raíz y la app en `/app/` |
| `package.json` → `build` | Typecheck + build + postbuild |

No hay que configurar nada a mano en el panel: `vercel.json` manda.

---

## 2. Primera vez

1. Entra a <https://vercel.com/new>.
2. Importa `sarch-codelab/InterfazPremiumEstiloDiscord`.
3. Framework: **Vite** (lo detecta solo con `vercel.json`).
4. **No** pongas variables de entorno todavía. Sin ellas la app funciona en
   modo local: mensajes, LFG, torneos, ajustes y voz con micrófono.
5. Deploy.

Queda en `https://<proyecto>.vercel.app`. La landing en `/`, la app en `/app/`.

Cada push a `main` redespliega automáticamente. Los PR traen su propia URL de
previsualización.

---

## 3. Qué comprobar después del primer deploy

| Comprobación | Esperado |
| --- | --- |
| `/` | Landing de RYVAK, fondo carbón |
| `/app/` | La aplicación carga (no pantalla en blanco) |
| `/app/#/rendimiento` | Sección de rendimiento |
| Consola del navegador | Sin 404 |
| Ajustes → Cuenta | Dice "Modo local (sin servidor)" |

Si `/app/` sale en blanco, es que el HTML pide un asset que no existe. El build
ya lo detecta antes de desplegar, así que no debería llegar aquí.

---

## 4. Variables de entorno

Todas son **públicas** (`VITE_` las hornea en el JS). Nunca pongas aquí una
llave `service_role`.

| Variable | Cuándo | Valor |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Cuando RYVAK tenga su proyecto | `https://xxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Con el anterior | `sb_publishable_…` o la `anon` JWT |
| `VITE_SFU_URL` | Solo si despliegas `server/sfu.mjs` | `wss://ryvak-sfu.fly.dev` |

### Ojo con `VITE_SFU_URL`

En local vale `/sfu` porque Vite lo proxya. **Ese valor no sirve en Vercel**:
allí no hay proxy y la ruta relativa se ignora a propósito (la app va directo a
malla en vez de esperar 8 segundos a un servidor que no existe).

Por eso, en Vercel:

- Sin SFU desplegado → **deja la variable vacía o no la pongas**.
- Con SFU desplegado → `wss://…` absoluta.

Vercel no ejecuta `server/sfu.mjs`: es un servidor de sockets de larga vida y
las funciones serverless no sirven para eso. Va en Fly/Railway/Render.

---

## 5. Dominio propio

1. Vercel → proyecto → **Settings → Domains**.
2. Añade `ryvak.gg` y `www.ryvak.gg`.
3. En tu registrador, apunta como Vercel indique (normalmente `A 76.76.21.21`
   y `CNAME cname.vercel-dns.com`).
4. HTTPS lo emite Vercel solo.

Después de conectar el dominio, si usas Supabase, añade esa URL en
**Authentication → URL Configuration** (`Site URL` y `Redirect URLs`), o el
login con Discord volverá a `localhost`.

---

## 6. Si algo falla

| Síntoma | Causa probable |
| --- | --- |
| `/app/` en blanco | Falta un asset. Mira el log del build: el postbuild falla ahí |
| 404 al recargar `/app/algo` | `vercel.json` no está en la raíz del repo |
| La landing pierde estilos | Se abrió `/landing.html` en vez de `/` |
| Login con Discord no vuelve | Falta la URL de Vercel en Supabase |
| Espera 8 s antes de la voz | `VITE_SFU_URL=/sfu` en Vercel: bórrala o pon la `wss://` |

---

## 7. Estado actual

Este sandbox **no tiene salida a internet hacia Vercel**, y el conector de
Vercel está desconectado en Arena. Por eso el despliegue no se puede lanzar
desde aquí: hay que hacerlo desde tu cuenta, con los pasos de arriba, o
conectando la app de Vercel en esta conversación.
