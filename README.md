# Interfaz Premium Estilo Discord

Demo funcional de una interfaz de chat estilo Discord: navegación por servidores y canales,
mensajes directos, reacciones, edición y borrado, temas, reproductor de audio y persistencia local.

> Nace del diseño de [Figma Make](https://www.figma.com/design/3KA4tKZkmM45YBzuaPg6rt/Interfaz-premium-estilo-Discord),
> reescrito para que **todo lo que se ve funcione de verdad**.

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

### Lo que **no** hace (y por qué)

- **Tiempo real multiusuario**: no hay backend. Los datos viven en tu navegador.
- **Voz y vídeo**: requiere WebRTC y un servidor de señalización.
- **Subida de archivos en el chat**: necesita almacenamiento remoto.
- **Notificaciones push**: requieren Push API y backend.

Estas funciones tienen sus botones marcados como no disponibles, no "muertos".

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
| `npm run generate:audio` | Regenera las pistas WAV del reproductor |

## 🏗️ Arquitectura

```
src/
├── app/
│   ├── App.tsx              # Composición, router y layout responsive
│   ├── types.ts             # Modelo de datos
│   ├── store/
│   │   ├── store.ts         # Estado global (useSyncExternalStore) + acciones
│   │   ├── seed.ts          # Datos iniciales
│   │   └── router.ts        # Router por hash
│   ├── lib/
│   │   ├── audio.ts         # Reproductor (HTMLAudioElement)
│   │   ├── format.ts        # Fechas en español
│   │   └── useHotkeys.ts    # Atajos de teclado
│   └── components/
│       ├── chat/MessageList.tsx   # Corazón del chat (envío, edición, reacciones)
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
