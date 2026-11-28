# RYVAK — Built for players.

Chat de comunidades con **búsqueda de grupo, torneos con bracket, seguridad para menores y
modo de rendimiento medible**. Funciona sin backend y se conecta a Supabase cuando quieras.

> Nace del diseño de [Figma Make](https://www.figma.com/design/3KA4tKZkmM45YBzuaPg6rt/Interfaz-premium-estilo-Discord),
> reescrito para que **todo lo que se ve funcione de verdad**.
>
> El análisis de mercado que justifica estas funciones está en [ESTRATEGIA-GAMER.md](./ESTRATEGIA-GAMER.md).

## 🎨 Identidad

| Elemento | Valor |
|---|---|
| **Negro carbón** | `#0A0A0B` → `#242428` — no negro puro: cansa la vista y aplana el relieve |
| **Violeta eléctrico** | `#7C3AED` — identidad y acciones primarias |
| **Verde ácido** | `#A3F51E` — acento distintivo; solo para estado positivo y foco |
| **Titulares** | Space Grotesk — geométrica, contundente |
| **Texto corrido** | Inter — legibilidad a 14 px |
| **Símbolo** | La R de RYVAK, reconocible sin el nombre |

Todo vive en `src/app/lib/brand.ts` y `src/styles/theme.css`. Cambiar el nombre o un color es
editar **un archivo**, no veinte componentes.

**Accesibilidad del color, verificada:** texto `17.5:1`, ácido `14.7:1`, violeta-soft `5.6:1`
(todos AA). El violeta puro da `3.47:1` y por eso **nunca** se usa como texto pequeño: solo como
fondo con texto blanco encima (`5.7:1`).

Los assets de marca están en `public/brand/` (iconos PWA, incluida la variante `maskable`) y
`src/assets/brand/` (símbolo y wordmark para el bundle).

## 🎮 La capa gamer

| Función | Qué resuelve |
|---|---|
| **Buscar grupo (LFG)** | Matchmaking por juego, región, rango, roles y horario. Lo que hoy se hace en un canal lleno de mensajes que nadie lee |
| **Torneos con bracket** | Inscripción de equipos, eliminación directa, registro de resultados y avance automático. Sin bots ni hojas de cálculo |
| **Perfil de jugador** | Juego, rango, roles, región y horario. Alimenta el orden de LFG |
| **Seguridad** | DMs solo de amigos por defecto, modo menor, aviso de enlaces de estafa, reportes y lista de dominios bloqueados |
| **Voz** | WebRTC real: medidor de micrófono en vivo, mute, ensordecer, ajustes por juego. Ver [VOZ.md](./VOZ.md) |
| **Rendimiento** | Modo liviano automático según tu hardware, medición de FPS y de memoria, y un panel que lo demuestra |

## ⚡ Rendimiento

La queja número uno contra las apps de chat es el consumo. Aquí está atacado en tres capas:

1. **Modo liviano** (`data-perf="max"`): apaga `backdrop-filter`, animaciones, sombras y capas
   decorativas con una sola regla CSS. Sin re-renderizar React.
2. **Detección automática**: pocos núcleos, poca memoria, ahorro de datos o
   `prefers-reduced-motion` activan el modo liviano solos.
3. **Presupuesto de render**: en modo liviano se pintan menos mensajes por página y las
   listas largas quedan aisladas con `contain: layout style paint`.

El SDK de Supabase **no** entra en el bundle si no lo usas: se carga con `import()` diferido.

Mídelo tú mismo en `#/rendimiento`.

## ✨ Qué funciona

| Función | Estado |
|---|---|
| Enviar mensajes (con optimistic UI) | ✅ Enter envía, Shift+Enter salto de línea |
| Editar y borrar mensajes propios | ✅ Desde el menú contextual |
| Reacciones | ✅ Con contador y estado propio |
| Servidores y canales independientes | ✅ Cada servidor tiene sus canales |
| Crear / renombrar / eliminar canales | ✅ Persistente |
| Mensajes directos | ✅ Con contador de no leídos |
| Temas (3) | ✅ Persistidos |
| Perfil: nombre, usuario, avatar y banner | ✅ Avatar/banner con validación de tipo y tamaño |
| Reproductor de audio real | ✅ Pistas WAV sintetizadas con volumen, seek y bucle |
| URLs compartibles | ✅ `#/c/:servidor/:canal` y `#/dm/:conversacion` |
| Persistencia | ✅ `localStorage` con versionado |
| Atajos de teclado | ✅ `Ctrl+K`, `Ctrl+,`, `Esc` |
| Accesibilidad | ✅ Foco visible, roles, `aria-*`, menús por teclado |
| Rutas de producto | ✅ `#/lfg`, `#/torneos`, `#/perfil`, `#/seguridad`, `#/rendimiento` |

### Lo que **no** hace (y por qué)

- **Vídeo**: WebRTC lo soporta, pero no está cableado en la UI
- **Subida de archivos**: necesita almacenamiento remoto (Supabase Storage lo cubre).
- **Notificaciones push**: requieren Push API y una función en el servidor.

## 🎙️ Voz

Dos transportes, elegidos solos:

| Modo | Cuándo se usa | Cómo funciona |
| --- | --- | --- |
| **Malla P2P** | hasta ~4 personas, sin servidor | WebRTC directo, señalización por Supabase |
| **SFU** | grupos grandes, con servidor | `server/sfu.mjs`, una sola subida por persona |

En malla, cada persona sube su audio N−1 veces (10 personas = 90 flujos de
subida). Con SFU sube **una** copia sin importar cuántos haya:

| Personas | Subidas con malla | Subidas con SFU |
| ---: | ---: | ---: |
| 4 | 12 | 4 |
| 10 | 90 | 10 |

Captura real de micrófono, medidor con `AnalyserNode`, supresión de ruido
configurable (apágala en shooters), cambio de dispositivo en caliente y, en el
panel, la lista de participantes con quién está hablando.

El micrófono y el medidor funcionan **sin backend**. Para hablar entre dos
personas por malla hace falta ejecutar también `supabase/voice.sql`. Para el
SFU, `npm run sfu`.

- **[VOZ.md](./VOZ.md)** — malla: señalización, STUN/TURN, ajustes de gamer.
- **[SFU.md](./SFU.md)** — SFU: protocolo, despliegue, qué falta.

## 🗂️ Estructura del sitio

```
/        landing pública (un solo HTML, 37 KB, sin dependencias)
/app/    la aplicación
```

`npm run build` deja las dos en `dist/` y `npm run serve` levanta un servidor
que reproduce el sitio final, con la landing en la raíz y la app en `/app/`.

Publicado en Vercel:

```
https://ryvak-app.vercel.app        landing
https://ryvak-app.vercel.app/app/   la aplicación
```

El repo trae `vercel.json`; el proyecto está enlazado a `main`, así que cada
push redespliega solo. Detalles en **[VERCEL.md](./VERCEL.md)**.

## 🔌 Conectar el backend (opcional)

Sin configurar nada, todo funciona en local. Para activar cuentas y tiempo real:

```bash
cp .env.example .env
# rellena VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev
```

1. Crea un proyecto nuevo en [supabase.com](https://supabase.com) — **no** reutilices la base
   de otro producto: este esquema crea sus propias tablas `nx_*`.
2. Abre **SQL Editor** y ejecuta, en este orden:
   [`supabase/schema.sql`](./supabase/schema.sql) y [`supabase/voice.sql`](./supabase/voice.sql).
   Son idempotentes y crean tablas, RLS, triggers y realtime.
3. En **Authentication → Providers** activa solo **Discord**. Esa es la decisión del
   producto: sin formularios, sin contraseñas, sin Google. La app tiene modo local para
   probar sin backend, pero la cuenta real entra por Discord.
4. Copia la URL del proyecto y la llave `publishable` al `.env` (y a Vercel).
5. Reinicia. En Ajustes → *Cuenta y Sync* verás "Conectado a Supabase".

**Qué hace el esquema**

- `nx_profiles`, `nx_spaces`, `nx_channels`, `nx_members`
- `nx_messages` con índice para scroll infinito y `unique (author_id, client_id)`
  para reconciliar el mensaje optimista sin duplicados
- `nx_reactions`, `nx_lfg_posts`, `nx_lfg_members` (con trigger de cupos)
- `nx_tournaments`, `nx_teams`, `nx_matches`
- `nx_reports`, `nx_blocked_links`
- **RLS en todas las tablas**: nadie lee lo que no le toca
- Trigger que crea el perfil al registrarse, con handle único

Sin backend, la app lo dice con claridad en Ajustes y en el diálogo de acceso: no finge
tener una cuenta.

## 🚀 Empezar

```bash
npm install
npm run dev          # http://localhost:5173
```

## 🧰 Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Typecheck + build de producción |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (0 warnings permitidos) |
| `npm test` | Tests con Vitest |
| `npm run build:standalone` | Genera `preview.html` (un solo archivo, abre con doble clic) |
| `npm run serve` | Sirve `dist/` como en producción: landing en `/`, app en `/app/` |
| `npm run sfu` | Servidor de voz SFU en `:8787` |
| `npm run test:sfu` | 12 pruebas del SFU con sockets reales |
| `npm run generate:audio` | Regenera las pistas WAV del reproductor |

## 🏗️ Arquitectura

```
src/
├── app/
│   ├── App.tsx              # Composición, router y layout responsive
│   ├── types.ts             # Modelo de datos
├── supabase/
│   └── schema.sql           # Tablas + RLS + triggers + realtime
│   ├── store/
│   │   ├── store.ts         # Estado del chat (useSyncExternalStore) + acciones
│   │   ├── social.ts        # LFG, torneos, seguridad y analizador de enlaces
│   │   ├── seed.ts          # Datos iniciales
│   │   └── router.ts        # Router por hash
│   ├── types/
│   │   └── social.ts        # Juegos, LFG, torneos, seguridad
│   ├── lib/
│   │   ├── audio.ts         # Reproductor (HTMLAudioElement)
│   │   ├── format.ts        # Fechas en español
│   │   ├── useHotkeys.ts    # Atajos de teclado
│   │   ├── perf.ts          # Modo de rendimiento, FPS y memoria
│   │   ├── supabaseClient.ts# Cliente diferido (opcional)
│   │   └── backend.ts       # Auth, mensajes y realtime
│   └── components/
│       ├── chat/MessageList.tsx   # Corazón del chat (envío, edición, reacciones)
│       ├── chat/LinkWarning.tsx   # Aviso de enlaces peligrosos
│       ├── lfg/LfgView.tsx        # Búsqueda de grupo
│       ├── tournaments/…          # Bracket y resultados
│       ├── profile/…              # Perfil de jugador
│       ├── safety/…               # Centro de seguridad
│       ├── perf/…                 # Panel de rendimiento
│       ├── auth/…                 # Diálogo de acceso
│       ├── ChannelView.tsx / DmView.tsx
│       ├── ChannelSidebar.tsx / ServerSidebar.tsx / HomeSidebar.tsx
│       ├── MembersList.tsx / UserPanel.tsx / SettingsOverlay.tsx
│       └── ui/                    # IconButton, Modal, Popover
└── styles/                  # Tailwind 4 + variables de tema
```

**Decisiones clave**

- **Sin librería de estado**: `useSyncExternalStore` con ~120 líneas evita 15 KB de dependencias.
- **Router por hash**: funciona incluso abriendo el archivo con `file://`.
- **Temas con CSS custom properties**: cambiar de tema no re-renderiza nada.
- **Validación de imágenes** antes de leerlas (tipo y 3 MB máximo).
- **La app nunca depende del backend**: sin configuración arranca en local, y los errores de
  red degradan a local en lugar de romper la interfaz.
- **Un solo chunk de JS**: `inlineDynamicImports` mantiene `preview.html` realmente autónomo.

## ♿ Accesibilidad

- Todos los botones de icono tienen `aria-label`.
- Menús con `role="menu"`, flechas, `Home`/`End` y `Escape`.
- Diálogos con `aria-modal`, foco atrapado y devolución del foco.
- Región `role="log"` con `aria-live` en el chat.
- Contraste de textos secundarios ≥ 4.5:1.
- `prefers-reduced-motion` respetado.
- Enlace "Saltar al contenido" y landmarks (`nav`, `main`, `aside`).
- Verificado por un test que falla si algún botón queda sin nombre accesible.

## 🤝 Contribuir

1. `npm install`
2. Rama nueva → cambios
3. `npm run lint && npm run typecheck && npm test`
4. Pull request (el CI ejecuta lo mismo)

## 📄 Licencia y créditos

Componentes de [shadcn/ui](https://ui.shadcn.com/) (MIT) adaptados; iconos de
[lucide](https://lucide.dev/). Estética inspirada en Discord, sin afiliación.
