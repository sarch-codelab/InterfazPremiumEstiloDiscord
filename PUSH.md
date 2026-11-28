# Notificaciones push

Que el móvil avise **con la app cerrada**. Sin esto, la PWA solo existe cuando la abres.

---

## Cómo funciona

```
mensaje nuevo
   │
   ├─ Supabase Realtime  ──►  server/push.mjs  (escucha INSERT en nx_messages)
   │                              │
   │                              ├─ ¿a quién?  miembros del espacio, menos el autor
   │                              ├─ suscripciones de esas personas
   │                              └─ push cifrado (VAPID, RFC 8291)
   │                                     │
   └─────────────────────────────────────┴─► service worker (app cerrada)
                                                 └─ showNotification()
```

Nada sondea: el servidor se enter钩a por Realtime y solo trabaja cuando alguien escribe.

---

## Puesta en marcha

### 1. Claves VAPID

```bash
npx web-push generate-vapid-keys
```

Salen dos claves. **La privada no va nunca al navegador.**

| Variable | Dónde | Para qué |
| --- | --- | --- |
| `VITE_VAPID_PUBLIC_KEY` | Vercel (build) | El navegador la usa al suscribirse |
| `VAPID_PUBLIC_KEY` | servidor de push | Firmar |
| `VAPID_PRIVATE_KEY` | servidor de push | Firmar |
| `VAPID_SUBJECT` | servidor de push | `mailto:` de contacto |

### 2. Levantar el servidor

```bash
SUPABASE_URL=https://xxx.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=... \
VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... \
npm run push
```

O por Docker:

```bash
docker build -f Dockerfile.push -t ryvak-push .
docker run -p 8788:8788 --env-file .env.push ryvak-push
```

`/health` responde `{"service":"ryvak-push","status":"ok"}`.

### 3. Probar sin molestar a nadie

```bash
npm run push -- --dry-run
```

Valida la configuración y se conecta a Realtime, pero **no envía**. Es lo que
hay que hacer en el primer despliegue.

### 4. Activar en el móvil

Ajustes → Notificaciones → *Activar notificaciones*.

En **iPhone** hay que instalar la app en la pantalla de inicio primero: Safari
no permite push a una pestaña normal. Es una restricción de Apple, no nuestra.

---

## Decisiones que no se deben deshacer

**Nunca se pide permiso al arrancar.** Un diálogo de permiso sin contexto se
deniega por reflejo, y una vez denegado el navegador no deja volver a pedirlo.
Se pide con un botón que dice exactamente qué va a pasar.

**Las suscripciones muertas se borran.** Un 404 o 410 significa que ese navegador
ya no existe. Si no se limpian, se acumulan para siempre y cada envío tarda más.

**El autor nunca recibe su propio mensaje.** Suena obvio; es la mitad de los
errores de este tipo de sistemas.

**El payload no lleva la clave privada.** El servidor tiene la suya; la
suscripción solo lleva el destino (`endpoint`, `p256dh`, `auth`).

---

## Lo que **no** hace

- **No hay push para llamadas entrantes con la app cerrada.** Necesitaría un
  servicio que llame a la API de push en el momento de la llamada, con la misma
  infraestructura. Es el siguiente paso natural, pero es otro trabajo.
- **No agrupa por canal en el sistema operativo** más allá de `tag`: dos
  mensajes del mismo canal comparten notificación; de canales distintos, no.
- **No respeta el modo No molestar del sistema.** El navegador lo hace por su
  cuenta; nosotros no lo empeoramos.

---

## Coste

Cada push son ~1-2 KB hacia el servicio del navegador (FCM, Mozilla, Apple).
Es gratis y no toca la cuota de Supabase: el servidor solo lee
`suscripciones` y `nx_members`, que son consultas pequeñas.

---

## Archivos

| Archivo | Qué es |
| --- | --- |
| `server/push.mjs` | Servidor: Realtime, destinatarios, envío, limpieza |
| `public/sw.js` | Service worker: recibe el push y abre la app al tocar |
| `src/app/lib/push.ts` | Cliente: permiso, suscripción, guardar en la base |
| `src/app/components/SettingsOverlay.tsx` | El botón de activar, con el estado real |
| `Dockerfile.push` | Imagen mínima para desplegar |
