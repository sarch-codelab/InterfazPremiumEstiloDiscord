# SFU — voz para grupos grandes

Cómo funciona el servidor de voz de RYVAK, cuándo usarlo y cómo desplegarlo.
La malla P2P (ver [VOZ.md](VOZ.md)) sigue existiendo; el SFU entra encima para
salas grandes.

---

## 1. Por qué existe

En la malla, cada persona abre una conexión con **cada** persona. Eso significa
que si estás en una sala de 10, subes tu audio 9 veces.

| Personas | Subidas por persona (malla) | Subidas totales | Subidas por persona (SFU) |
| -------- | --------------------------: | --------------: | ------------------------: |
| 2        |                           1 |               2 |                         1 |
| 4        |                           3 |              12 |                         1 |
| 6        |                           5 |              30 |                         1 |
| 10       |                           9 |              90 |                         1 |

La consecuencia práctica: en malla, con 6 personas, una conexión de subida
doméstica (10–20 Mbps reales) empieza a sufrir y el CPU del navegador sube por
los codificadores. Con SFU subes **una** copia sin importar cuántos haya.

Límite actual del servidor: **12 personas por sala**. Por encima de eso el
cuello pasa a ser el servidor y el ancho de banda de bajada de cada cliente.

---

## 2. Cómo se elige el transporte

Automático, sin que el usuario decida:

```
¿Existe VITE_SFU_URL?
├── Sí  → conecta al SFU
│         └── si falla (8 s sin respuesta) → cae a la malla y avisa
└── No  → malla P2P por Supabase
          └── si tampoco hay Supabase → solo prueba de micrófono
```

La degradación es intencionada: es mejor una llamada por malla que no tener
voz. En la interfaz se ve el transporte activo junto al estado del canal
(`SFU · 24 ms` o `Malla P2P`).

---

## 3. Protocolo

WebSocket con JSON. Una conexión por persona, no por par.

### Cliente → servidor

| Mensaje                         | Para qué                                  |
| ------------------------------- | ----------------------------------------- |
| `{type:'ready'}`                | Ya monté el `RTCPeerConnection`           |
| `{type:'sdp', to, sdp, kind}`   | Oferta o respuesta, dirigida a una persona |
| `{type:'ice', to, candidate}`   | Candidato ICE, dirigido a una persona      |
| `{type:'mute', muted}`          | Estado de silencio, visible para todos     |
| `{type:'speaking', level}`      | Nivel 0–1, para el indicador de voz        |
| `{type:'ping', t}`              | Medir latencia                             |

### Servidor → cliente

| Mensaje                              | Cuándo                                   |
| ------------------------------------ | ---------------------------------------- |
| `{type:'welcome', peerId, peers}`    | Al entrar: tu id y quién más está         |
| `{type:'peers', peers}`              | Lista actualizada                         |
| `{type:'peer-joined' / 'peer-left'}` | Alguien entra o sale                      |
| `{type:'peer-ready'}`                | Ese par ya puede recibir ofertas          |
| `{type:'peer-muted' / 'peer-speaking'}` | Estado y nivel de otra persona         |
| `{type:'sdp' / 'ice'}`               | Señalización reenviada                    |
| `{type:'pong', t}`                   | Respuesta al ping                         |
| `{type:'error', code}`               | `room-full`, `server-shutdown`            |

### Conexión

```
ws(s)://servidor/?room=voice%3Acanal-4&name=TuNombre
```

El `room` es el mismo identificador que ya usa la malla (`voice:<id-canal>`), así
que ambos transportes comparten sala lógicamente.

---

## 4. Quién ofrece y quién responde

Regla fija para evitar ofertas cruzadas (el clásico "both polite" que rompe la
negociación):

- **Quien llega ofrece** a los que ya están.
- Un par que recibe `peer-ready` ofrece a ese par.

Nunca los dos a la vez en el mismo par.

---

## 5. Correr en local

```bash
npm run sfu        # terminal 1 → ws://localhost:8787
npm run dev        # terminal 2 → http://localhost:5173/app/
```

En `.env`:

```
VITE_SFU_URL=/sfu
```

La ruta relativa la proxya Vite a `127.0.0.1:8787` (ver `vite.config.ts`). Así el
navegador ve `wss://` al mismo origen y no hay contenido mixto ni CORS.

Comprobación rápida:

```bash
curl http://localhost:8787/health
# {"service":"ryvak-sfu","status":"ok","rooms":0,"peers":0,...}
```

### Pruebas

```bash
npm run test:sfu        # 12 pruebas con sockets reales
npx vitest run src/app/lib/sfu.test.ts   # 12 pruebas del cliente
```

Las del servidor cubren: handshake, entrada en sala, reenvío de SDP e ICE,
estado de mute, ping/pong, mensajes corruptos, falta de sala, salida,
sala completa.

---

## 6. Desplegar

El servidor es un solo archivo con una dependencia (`ws`). Cualquier host que
acepte WebSocket sirve.

### Fly.io (recomendado: tiene región en Miami, cerca del público objetivo)

```bash
fly launch --config fly.sfu.toml --no-deploy
fly deploy --config fly.sfu.toml
# queda en wss://ryvak-sfu.fly.dev
```

### Docker / Railway / Render

```bash
docker build -f Dockerfile.sfu -t ryvak-sfu .
docker run -p 8787:8787 ryvak-sfu
```

En Railway/Render: apuntar el servicio al `Dockerfile.sfu`, puerto 8787, health
check en `/health`.

### Conectar la app

```
VITE_SFU_URL=wss://ryvak-sfu.fly.dev
```

Sin barra final. La app acepta `wss://`, `ws://` y rutas relativas; rechaza
`https://` porque el esquema de WebSocket es propio.

---

## 7. Producción: lo que falta

| Tema             | Estado                    | Qué falta                                              |
| ---------------- | ------------------------- | ------------------------------------------------------ |
| TLS              | Lo pone el host           | Nada si va por Fly/Railway                            |
| TURN             | No hace falta con SFU     | El SFU es el punto medio; no hay NAT entre pares       |
| Escalado         | Una instancia             | Varias instancias necesitan salas fijas por nodo       |
| Autenticación    | **Ninguna**               | Validar el token de Supabase antes de aceptar la sala  |
| Límite por IP    | No                        | Evita que un script abra 1000 salas                    |
| Grabación        | No                        | El servidor no descodifica audio, así que no puede     |
| Métricas         | `/health` con contadores  | Prometheus si hace falta panel                          |

**Prioridad 1: autenticación.** Hoy cualquiera con la URL puede entrar a una
sala. En la malla lo cubre RLS de Supabase; en el SFU no hay nada equivalente
todavía. Antes de exponerlo a internet hay que validar el JWT de Supabase en el
handshake.

---

## 8. Archivos

| Archivo                          | Qué es                                        |
| -------------------------------- | --------------------------------------------- |
| `server/sfu.mjs`                 | Servidor: salas, reenvío, mute, ping           |
| `scripts/test-sfu.mjs`           | 12 pruebas contra sockets reales               |
| `src/app/lib/sfu.ts`             | Cliente: conexión, mensajes, latencia          |
| `src/app/lib/sfu.test.ts`        | Pruebas del cliente y del adaptador            |
| `src/app/lib/voice.ts`           | Elige transporte y negocia (SFU o malla)       |
| `src/app/components/voice/VoicePanel.tsx` | Participantes, niveles, transporte     |
| `Dockerfile.sfu`                 | Imagen mínima                                  |
| `fly.sfu.toml`                   | Configuración de Fly                          |
| `vite.config.ts`                 | Proxy `/sfu` en desarrollo                     |
