# Voz en RYVAK

## Qué está implementado

| Pieza | Estado |
|---|---|
| Captura de micrófono | ✅ Real, con permisos y manejo de errores |
| Medidor de nivel en vivo | ✅ Real (`AnalyserNode`), no simulado |
| Supresión de ruido / eco / ganancia | ✅ Configurable en caliente, sin reconectar |
| Cambio de micrófono en caliente | ✅ `replaceTrack`, sin cortar la llamada |
| Silenciar / ensordecer | ✅ Con estado visual |
| Volumen de salida | ✅ Por participante |
| Conexión P2P entre navegadores | ✅ WebRTC con señalización por Supabase |
| Presencia en el canal | ✅ Tabla `nx_voice_presence` + realtime |
| Salida limpia (LED del mic apagado) | ✅ `track.stop()` al salir |

## Cómo funciona la señalización

WebRTC necesita un canal aparte para intercambiar tres cosas: **oferta**, **respuesta** y
**candidatos ICE**. Eso no puede ir por el mismo canal de audio.

Aquí ese canal es una tabla de Supabase (`nx_voice_signals`) con realtime:

```
Navegador A                    Supabase                     Navegador B
    │                             │                              │
    ├── insert offer ────────────►│                              │
    │                             ├── realtime ─────────────────►│
    │                             │                              │
    │◄──────────────── realtime ──├── insert answer ─────────────┤
    │                             │                              │
    │◄───── ICE candidates ───────┼────── ICE candidates ───────►│
    │                             │                              │
    └──────────── audio P2P directo (no pasa por Supabase) ──────┘
```

**El audio nunca pasa por Supabase.** Solo viajan unas cuantas filas de texto de unos cientos
de bytes. El coste de backend es prácticamente cero.

## El límite honesto: malla P2P

Con malla, cada persona se conecta con todas las demás. El número de conexiones crece como
`n(n−1)/2`:

| Personas | Conexiones | Ancho de banda de subida | Veredicto |
|---|---|---|---|
| 2 | 1 | 1× | Perfecto |
| 4 | 6 | 3× | Bien |
| 6 | 15 | 5× | Empieza a sufrir |
| 10 | 45 | 9× | Inaceptable |

**Para 5+ personas hace falta un SFU** (Selective Forwarding Unit). RYVAK no depende de un
servicio externo: el SFU está en este repositorio (`server/sfu.mjs`) y se activa solo.

La malla se queda como modo por defecto porque no necesita servidor: es lo que permite que el
micrófono y el medidor funcionen sin backend. El SFU entra cuando hay una URL configurada.

### Recomendación

- **Grupos de amigos (2–4)**: malla. Cero infraestructura, y a ese tamaño la latencia es la
  mínima posible porque el audio va directo.
- **Salas de 5–12**: SFU. Una sola subida por persona, sin TURN y sin tocar el router.
- **Más de 12**: hacen falta varias instancias con salas fijas por nodo. No está hecho.

Todo el detalle del SFU, el protocolo y el despliegue están en **[SFU.md](SFU.md)**.

## STUN y TURN

El código usa STUN público de Google, que resuelve la mayoría de las redes domésticas.

**Sin TURN propio, entre un 10 % y un 20 % de las conexiones fallarán** en redes corporativas,
universidades y NAT simétrico. Para producción:

1. Contrata TURN (Twilio, Metered, o `coturn` en un VPS).
2. Añádelo a `ICE_SERVERS` en `src/app/lib/voice.ts`.

Es un cambio de tres líneas y elimina la mayor fuente de "no me conecta".

## Ajustes que importan a un gamer

Están en el panel de voz, y no son decoración:

- **Supresión de ruido**: apagarla en shooters. Los algoritmos agresivos recortan pasos,
  recargas y disparos lejanos. En un juego de chat, déjala encendida.
- **Cancelación de eco**: obligatoria si alguien juega con altavoces.
- **Ganancia automática**: sube a quien habla bajo, pero también el ruido de fondo. En
  competitivo, mejor un volumen fijo y un micrófono decente.

## Qué NO está hecho

- **Voz en móvil con pantalla bloqueada**: requiere Audio Session API y está limitado por el SO.
- **Detección de actividad de voz (VAD) para silenciar solo**: hoy se silencia a mano.
- **Grabación de llamadas**: pendiente y con implicaciones legales por país.
- **Cancelación de eco del propio juego**: eso lo hace el SO, no el navegador.

## Probar hoy

1. `npm run dev`
2. Entra a un canal de voz desde la barra lateral.
3. Acepta el permiso del micrófono.
4. Habla: el medidor debe moverse en verde.

Eso funciona **sin backend**. Lo que falta sin backend es hablar con otra persona.
