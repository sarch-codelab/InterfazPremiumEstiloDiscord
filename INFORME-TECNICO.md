# Informe técnico — Interfaz Premium Estilo Discord

**Fecha:** 28/11/2026
**Alcance:** auditoría completa de `main` (commit `bf884a7`)
**Veredicto:** es un **prototipo visual (mockup interactivo)**, no una aplicación funcional. La UI está muy cuidada y es responsive, pero no hay backend, ni persistencia, ni enrutado real, ni tests.

---

## Resumen ejecutivo

| Área | Estado | Impacto |
|---|---|---|
| Funcionalidad real | ❌ **No hay backend** | Nada se guarda; al recargar se pierde todo |
| Rendimiento | ⚠️ Mejorable | 1.3 MB de imágenes sin optimizar en runtime |
| Accesibilidad | ❌ Muy deficiente | 74 de 78 botones sin nombre accesible |
| Calidad de código | ⚠️ Media | Sin `tsconfig`, linter, ni tests |
| Mantenibilidad | ⚠️ Media | ~55 dependencias y 46 componentes sin usar |
| Seguridad | ⚠️ Bajo riesgo | Subida de archivos sin validar; es local, no hay servidor |
| Despliegue | ⚠️ Limitado | Rutas absolutas rompen subcarpetas |

**Esfuerzo estimado para convertirlo en producto:** 3–5 semanas para un MVP con backend y autenticación.

---

## 1. Problemas funcionales (los más graves)

### 1.1 `ChatArea` no envía mensajes — INPUT DECORATIVO
`src/app/components/ChatArea.tsx:77,209`

```tsx
const [message, setMessage] = useState('');
// ...input con onChange={(e) => setMessage(e.target.value)}
```

El estado `message` **solo se escribe, nunca se lee**. No hay `onKeyDown`, ni `onSubmit`, ni `onClick` en el botón de enviar. Además `messages` es una constante de módulo (línea 42), así que **no se puede añadir nada**. Escribes y pulsas Enter y no ocurre absolutamente nada.

> Contraste: `DMChannel.tsx` **sí** implementa `sendMessage()`. La inconsistencia hace más visible el fallo.

### 1.2 Los 4 servidores muestran siempre el mismo contenido
`src/app/components/ServerSidebar.tsx:24` + `App.tsx`

```tsx
const [activeServer, setActiveServer] = useState(servers[0].id);
// se usa SOLO para resaltar el icono:
activeView === 'server' && activeServer === server.id ? 'bg-[#5865F2]' : ...
```

`activeServer` **no se pasa a ningún padre**. `App` mantiene un único `channelMap` hardcodeado, así que Gaming, Music, Design y Code muestran los mismos canales (`general`, `random`, `memes`, `resources`). Al pulsar otro servidor **solo cambia el color del icono**.

### 1.3 Los canales están hardcodeados en `App.tsx`
`src/app/App.tsx:14-22`

```tsx
const channelMap: Record<string, { name: string; type: 'text' | 'voice' }> = {...}
```

No hay modelo de datos: los canales viven en el componente raíz. No se pueden crear, renombrar ni borrar. El botón **"Crear Canal"** de `ChannelSidebar` no hace nada.

### 1.4 El reproductor de música no reproduce audio
`src/app/components/MusicPlayer.tsx`

- No hay `<audio>` ni `HTMLAudioElement` en todo el proyecto (verificado).
- `isPlaying` solo intercambia los iconos Play/Pause.
- `progress`/`volume` son sliders que no están conectados a nada.
- La canción "Midnight Dreams" es texto fijo.

### 1.5 No hay persistencia: todo se pierde al recargar
Un único dato sobrevive: el tema (`localStorage`, `App.tsx:34,51`). Se pierden los mensajes que escribes en los DM, las reacciones, los mensajes borrados, el avatar/banner que subes en Ajustes y el ancho del sidebar.

### 1.6 Botones muertos: 45 de 78 (57%) sin `onClick`
Medido sobre `src/app/components/*.tsx`. Sin acción alguna:

| Componente | Botones inertes |
|---|---|
| Barra de canales | Crear Canal, invitar, ajustes de servidor |
| Cabecera del chat | Buscar, notificaciones, fijados, miembros, ajustes |
| Input del chat | Adjuntar (+), regalo, stickers, emojis |
| Reproductor | Shuffle, anterior, siguiente, repeat, volumen |
| DM | Llamada, videollamada |
| Servidores | Añadir servidor |
| Inicio | Explorar servidores, notificaciones, brújula |

### 1.7 El menú contextual muestra acciones que no funcionan
`ChatArea.tsx` y `DMChannel.tsx`

De 8 acciones, solo funcionan **Copiar texto** y **Eliminar** (y solo en DM). Sin implementar: Reaccionar, Responder, Fijar, Copiar enlace, Editar, Marcar como no leído.

### 1.8 Desajuste de identidad de usuario
- `UserPanel`, `MyProfileCard`, `HomePage` → **JohnDoe** (`@elsanchezok`)
- `ChatArea` (`isOwn`) → **JohnDoe**
- `DMChannel` (`OWN_NAME`) → **elsanchezok**

Funciona por casualidad. No hay noción de "usuario actual".

### 1.9 Hover-only: acciones inalcanzables en táctil
`DMChannel.tsx` — las acciones rápidas de cada mensaje usan `hidden group-hover:flex`. En un dispositivo táctil **no hay hover**, así que reaccionar con un toque y abrir el menú `⋯` son inaccesibles ahí.

### 1.10 Contenido no adaptado al canal
`ChatArea` muestra siempre el mensaje fijo *"¡Bienvenido a #general!"* aunque estés en `#memes`, `#random` o `#resources`.

---

## 2. Problemas de accesibilidad

### 2.1 78 botones, solo 4 con `aria-label`
Los 4 son: `Inicio`, `Volver` (×2) y los iconos de servidor. **74 botones solo contienen un icono SVG**, sin texto ni nombre accesible. Un lector de pantalla anuncia "botón" y nada más.

### 2.2 8 imágenes con `alt=""` donde no son decorativas
`MembersList` (×2), `UserPanel` (×2), `HomeSidebar`, `MyProfileCard`, `UserProfileCard`... Algunas son fondos (`aria-hidden` correcto), pero **los avatares también están sin `alt`**.

### 2.3 Sin navegación por teclado en el menú contextual
`ContextMenu.tsx` tiene `role="menu"` y `role="menuitem"`, pero **no implementa** `ArrowUp/Down` para navegar ni `Tab` controlado. Tampoco mueve el foco al abrirse ni lo devuelve al cerrar.

### 2.4 Sin región viva (`aria-live`) en el chat
Los mensajes nuevos y el indicador "Escribiendo…" no se anuncian a lectores de pantalla.

### 2.5 Contraste insuficiente
- `text-(--app-text)/40` sobre `#0d0d0d` ≈ **2.6:1** (WCAG AA exige 4.5:1).
- `text-(--app-text)/60` ≈ **4.2:1**, también por debajo.
- Afecta a timestamps, placeholders y textos secundarios — se usan profusamente.

### 2.6 Sin landmarks ni estructura semántica
No hay `<main>`, `<nav>`, `<aside>` ni `<header>`. Todo son `<div>`. Hay un solo `<h1>` (HomePage) y el resto de títulos saltan niveles.

### 2.7 Sin `prefers-reduced-motion`
Hay animaciones continuas (`animate-pulse`, `animate-bounce`, `loading-bar`) sin respetar la preferencia del sistema.

### 2.8 Idioma declarado incoherente
`<html lang="en">` pero **todo el contenido está en español**. Rompe la síntesis de voz y la traducción automática.

---

## 3. Problemas de rendimiento

### 3.1 Imágenes sin optimizar en runtime — 1.27 MB en el HTML autónomo
Ya reduje los PNG de **11.4 MB a 620 KB** (−95%), pero siguen siendo pesados para lo que muestran:

| Archivo | Tamaño | Se muestra a |
|---|---|---|
| `user-row-bg.jpg` (1200×446) | 88 KB | franja de ~200×64 px |
| `profile-effect-aurora.jpg` (1200×800) | 194 KB | banner de 340×80 px |
| `avatar-decor-dragon.png` (900×900) | 335 KB | 40–72 px |

**Recomendación:** generar `srcset` a 1×/2× o servir AVIF/WebP. Ahorro estimado: otros 400 KB.

### 3.2 El JS importa CSS-in-JS de Material UI sin usarlo
`@mui/material` + `@emotion` están en dependencias (≈150 KB con gzip) y `recharts` (≈100 KB), pero **no se usan en ningún componente de la app**. Solo los referencian archivos `ui/` que nadie importa.

> **Análisis del bundle:** 306 KB → 88.8 KB gzip. Con tree-shaking correcto y limpieza de dependencias podría bajar a ~60–70 KB gzip.

### 3.3 46 componentes `ui/` y ~55 dependencias muertas
`src/app/components/ui/` tiene 46 archivos (calendario, carrusel, tabla, gráficas, menubar, drawer…). La app importa **uno solo**: `popover` (usado por `UserPanel`). El resto son ~5.000 líneas de código muerto (5.083 exactas) que ensucian el repo y confunden a cualquiera que lo lea.

### 3.4 Sin virtualización ni paginación de mensajes
`messages.map()` renderiza todo. Con un historial real de miles de mensajes esto se degrada. `DMChannel` carga todas las conversaciones a la vez.

### 3.5 Sin `loading="lazy"` ni `decoding="async"`
Todas las imágenes se cargan de golpe al pintar.

### 3.6 `LoadingScreen` de 2.2 s artificiales y sin salida
`App.tsx:58` hace `setTimeout(..., 2200)` — no espera a nada real. Además, **si el usuario recarga 10 veces, ve 22 segundos de splash**. No respeta `prefers-reduced-motion` ni tiene forma de saltarlo.

### 3.7 `user-row-bg` se importa en 3 componentes distintos
`ChannelSidebar`, `HomeSidebar`, `MembersList`, `UserPanel` → Vite lo deduplica en el build, pero conceptualmente debería ser un solo fondo de layout.

### 3.8 El service worker cachea todo con estrategia inestable
`public/sw.js` hace **cache-first a la primera** (`cache.put` en cada fetch, sin expiración). Riesgo: sirve versiones viejas indefinidamente. No hay `skipWaiting` en update (solo en install), no hay versión ligada al hash del build, y **si un deploy rompe un asset, el usuario queda atascado** sin forma de purgar la caché.

---

## 4. Calidad de código y herramientas faltantes

| Falta | Detalle |
|---|---|
| **`tsconfig.json`** | No existe. TypeScript se compila sin verificación de tipos real. `npm run build` no ejecuta `tsc`. |
| **Linter** | Sin ESLint ni Prettier. |
| **Tests** | **Cero tests.** No hay Vitest, Jest, Playwright ni Testing Library. |
| **CI** | Sin `.github/workflows/`. No hay build automático, ni lint, ni deploy. |
| **`typecheck`** | No hay script `npm run typecheck`. |
| **Gestor de paquetes** | Hay `package-lock.json` pero también `pnpm.overrides` en `package.json` → señal de lockfiles mezclados. |
| **`.env.example`** | No existe (aunque tampoco hay variables de entorno aún). |
| **Arquitectura de estado** | Ninguna. Todo es `useState` en `App.tsx` (250 líneas con 9 estados y lógica de resize/breakpoints). |
| **Enrutado** | Sin router. El "navegar" es puro `useState`. No hay URLs: **no puedes enlazar a `#general` ni recargar sin volver a Inicio**. |
| **Separación de capas** | Componentes de 380 líneas con datos, estilos y lógica mezclados (`DMChannel`, `SettingsOverlay`). |

### 4.1 Riesgo: `localStorage` sin `try/catch`
`App.tsx:34,51` — en modo privado o con almacenamiento bloqueado lanza excepción y **tumba el render completo** (no hay Error Boundary).

### 4.2 Sin Error Boundary
Cualquier excepción en cualquier componente deja la pantalla en blanco.

---

## 5. Seguridad y privacidad

### 5.1 Subida de avatar/banner sin validación
`SettingsOverlay.tsx:141,172` — `accept="image/*"` es solo una sugerencia de UI. El código lee **cualquier** archivo con `FileReader.readAsDataURL` sin comprobar MIME, tamaño ni dimensiones. Un JPEG de 30 MB se convierte en un data URI de ~40 MB **en memoria**, sin límite.

### 5.2 Sin CSP ni cabeceras de seguridad
No hay `Content-Security-Policy`, `X-Frame-Options`, ni `Referrer-Policy`. Al no haber servidor, no se puede aplicar (otra carencia del despliegue).

### 5.3 Iconos y branding de Discord
Se usan colores y estética de Discord (`#5865F2`, `#3BA55D`). `ATTRIBUTIONS.md` menciona shadcn/ui y Unsplash, pero **no hay aviso sobre la marca Discord**. Para uso público es un riesgo de propiedad intelectual.

### 5.4 `manifest.webmanifest`
`start_url: "/"` y rutas absolutas → **si se despliega en una subruta** (`usuario.github.io/repo/`), la PWA se instala rota.

---

## 6. Bugs concretos detectados

| # | Bug | Ubicación | Gravedad |
|---|---|---|---|
| 1 | Escribir en el chat no hace nada | `ChatArea.tsx` | 🔴 Alta |
| 2 | Todos los servidores comparten canales | `ServerSidebar.tsx` / `App.tsx` | 🔴 Alta |
| 3 | Música sin audio | `MusicPlayer.tsx` | 🔴 Alta |
| 4 | Recargar borra todo | global | 🔴 Alta |
| 5 | Sin URLs / deep links | `App.tsx` | 🟠 Media |
| 6 | Acciones hover inalcanzables en móvil | `DMChannel.tsx` | 🟠 Media |
| 7 | `#general` fijo en el mensaje de bienvenida | `ChatArea.tsx` | 🟡 Baja |
| 8 | Identidad de usuario inconsistente | varios | 🟡 Baja |
| 9 | `LoadingScreen` 2.2 s artificiales en cada carga | `App.tsx:58` | 🟡 Baja |
| 10 | `localStorage` sin protección puede romper el render | `App.tsx` | 🟠 Media |
| 11 | Menú contextual sin navegación por teclado | `ContextMenu.tsx` | 🟡 Baja |
| 12 | Service worker sirve versiones viejas | `public/sw.js` | 🟠 Media |
| 13 | Rutas absolutas rompen despliegue en subcarpeta | `vite.config.ts` | 🟠 Media |

---

## 7. Lo que hace falta implementar

Ordenado por prioridad e impacto.

### 🥇 P0 — Para que sea una app real

1. **Modelo de datos y estado global**
   - Tipos: `Server`, `Channel`, `Message`, `User`, `Member`, `Reaction`.
   - Store: **Zustand** (ligero) o TanStack Query + Context.
   - Estado derivado: `activeServer → channels → messages`.

2. **Backend**
   - **Supabase** (Postgres + Realtime + Auth + Storage) es la opción natural: encaja con el resto del stack y da tiempo real gratis.
   - Alternativas: Firebase, o un Node/Fastify + Prisma.
   - Tablas: `users`, `servers`, `server_members`, `channels`, `messages`, `reactions`, `attachments`.
   - **RLS** (Row Level Security) obligatorio para que un usuario no lea canales ajenos.

3. **Autenticación**
   - Login/registro (email + OAuth con Discord/Google).
   - Sesión persistente, avatar y perfil desde el usuario real.
   - Elimina el hardcode de "JohnDoe / elsanchezok".

4. **Mensajería funcional**
   - Enviar con Enter, `Shift+Enter` para salto de línea.
   - Optimistic UI + estados: enviando / enviado / fallido (con reintento).
   - Reacciones reales, editar, borrar (soft delete), responder/citar.
   - Paginación infinita hacia arriba + virtualización (`@tanstack/react-virtual`).
   - Subida de adjuntos a Storage con validación (tipo, tamaño, compresión).

### 🥈 P1 — Para que se sienta profesional

5. **Enrutado** — React Router o TanStack Router:
   `/channels/:serverId/:channelId`, `/dm/:userId`. Recargar no pierde el contexto y se puede compartir enlace.

6. **Tiempo real** — Supabase Realtime (o WebSocket propio) para mensajes, presencia (en línea/inactivo/desconectado) e indicador de "escribiendo".

7. **Reproductor de música real**
   - `<audio>` real con una fuente legal (API de Spotify, Jamendo, o archivos propios).
   - Progreso y volumen conectados; cola de reproducción.
   - O bien eliminar el componente si no es objetivo del producto.

8. **Voz y vídeo** — WebRTC (LiveKit o Daily) para los canales de voz `General`, `Gaming`, `Music`.

9. **Accesibilidad (WCAG 2.1 AA)**
   - `aria-label` en los 74 botones de icono.
   - `alt` real en avatares.
   - Foco visible, navegación por teclado en menús y modales, `aria-live` en el chat.
   - Subir contrastes a ≥ 4.5:1.
   - Landmarks semánticos (`<nav>`, `<main>`, `<aside>`).
   - `prefers-reduced-motion` y `lang="es"`.

10. **Búsqueda** — filtrado por canal/servidor, con debounce y resaltado.

11. **Ajustes persistentes** — perfil, notificaciones, privacidad, atajos. Guardar en el backend, no en `useState`.

### 🥉 P2 — Calidad e infraestructura

12. **`tsconfig.json` estricto** + `npm run typecheck` (`tsc --noEmit`).
13. **ESLint + Prettier** y reglas de `jsx-a11y`.
14. **Tests**: Vitest + Testing Library (unidades/componentes) y Playwright (e2e de flujos clave).
15. **GitHub Actions**: lint → typecheck → test → build en cada PR.
16. **Error Boundary** + Sentry (o similar).
17. **Limpieza**: borrar `src/app/components/ui/` salvo `popover`; quitar ~55 dependencias; quitar `@mui/*`, `emotion`, `recharts`.
18. **Imágenes**: AVIF/WebP con `srcset`, o subirlas a Storage con transformación.
19. **PWA bien hecha**: manifest con rutas relativas, iconos maskable correctos, estrategia de caché con versión por hash y botón de "actualizar".
20. **Despliegue**: Vercel/Netlify o Pages con `base` configurado; cabeceras de seguridad.
21. **Documentación**: README real con arquitectura, `.env.example`, guía de contribución.

---

## 8. Ruta sugerida

| Fase | Duración | Entregable |
|---|---|---|
| **Fase 1** | 2–3 días | Limpieza: dependencias muertas, `tsconfig`, linter, Error Boundary, accesibilidad básica |
| **Fase 2** | 1 semana | Enrutado + estado global + autenticación |
| **Fase 3** | 1–2 semanas | Backend, mensajería real, realtime, adjuntos |
| **Fase 4** | 1 semana | Búsqueda, ajustes, tests, CI y despliegue |

**MVP demostrable:** 3 semanas. **Producto robusto:** 5–6 semanas.

---

## 9. Lo que ya está bien

No todo es negativo — la base visual es sólida:

- ✅ **Diseño visual muy cuidado**: glassmorphism, gradientes, sombras coherentes.
- ✅ **Responsive trabajado** con estrategia móvil/escritorio diferenciada.
- ✅ **Temas persistentes** (`default` / `deep` / `gray`) vía CSS custom properties.
- ✅ **`DMChannel` sí funciona**: enviar mensajes, reacciones, borrar, "escribiendo" simulado.
- ✅ **`ContextMenu` bien resuelto**: reposiciona para no salirse del viewport, cierra en Escape/scroll/resize/blur.
- ✅ **Buen feedback de hover/focus** en casi toda la UI.
- ✅ **PWA configurada** (manifest + iconos + service worker).
- ✅ **Cero dependencias de red en runtime** (fuentes de Google son lo único externo, y con fallback).

---

*Informe generado mediante inspección estática del código fuente y del bundle de producción. Todos los números (botones, aria-labels, tamaños, gzip) fueron medidos sobre el commit `bf884a7`.*
