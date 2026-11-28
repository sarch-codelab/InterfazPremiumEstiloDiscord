# TURN — el servidor que hace posible la voz en móvil

> Sin TURN, la voz funciona entre dos redes domésticas y falla en cuanto una de
> las dos es móvil. Esto no es un detalle: es la razón por la que "a veces sí y
> a veces no".

---

## 1. Por qué hace falta

Dos navegadores no se hablan directamente: tienen que atravesar el NAT de su
red. Primero se descubre la dirección pública con **STUN**. Si las dos redes son
"normales", eso basta y la conexión es directa.

El problema es el **NAT simétrico**, habitual en 4G/5G, hoteles y muchas
oficinas: cambia el puerto de salida por cada destino, así que los paquetes que
llegan de fuera no encuentran a quién entregarse. Ahí STUN no sirve y la
conexión directa es imposible.

El **TURN** resuelve eso: es un servidor que reenvía los paquetes. Ancho de
banda a cambio de conectividad.

| Escenario | Sin TURN | Con TURN |
| --- | --- | --- |
| Casa ↔ casa | ✅ | ✅ (directo) |
| Casa ↔ móvil 4G | ⚠️ a veces | ✅ |
| Móvil ↔ móvil 4G | ❌ | ✅ |
| Oficina con firewall ↔ casa | ❌ | ✅ |

---

## 2. La vía sin IP ni certificado (empieza aquí)

No hace falta servidor propio. **Open Relay** (de Metered) da TURN gratis con
**20 GB al mes**, TLS incluido, y escucha en **80 y 443**, que son los únicos
puertos que pasan muchos cortafuegos corporativos.

1. Cuenta gratis en <https://dashboard.metered.ca/signup?tool=turnserver>.
2. Copia tu `API_KEY` y monta la URL:

   ```
   https://TUAPP.metered.live/api/v1/turn/credentials?apiKey=TU_API_KEY
   ```

3. Ponla en Vercel como `VITE_TURN_API_URL`. **Nada más.**

La app pide esa URL al entrar a una sala y usa los `iceServers` que devuelve.
Si el endpoint no responde, sigue con STUN: se pierde alcance, no la llamada.

```ts
// lo que hace la app, en voice.ts → loadTurnFromApi()
const iceServers = await fetch(VITE_TURN_API_URL).then((r) => r.json());
new RTCPeerConnection({ iceServers });
```

| | Open Relay | coturn propio |
| --- | --- | --- |
| IP pública | no | sí |
| Certificado TLS | incluido | hay que emitirlo |
| Puertos 80/443 | sí | hay que abrirlos |
| Coste | gratis 20 GB/mes | VPS + ancho de banda |
| Control | ninguno | total |

Para empezar, Open Relay. Cuando el tráfico pase de 20 GB al mes (mucho: son
decenas de llamadas simultáneas durante horas) se justifica coturn.

---

## 3. Levantarlo tú (coturn)

Un servidor con IP pública, `coturn` instalado y estos tres puntos:

```bash
# 1. coturn
apt install coturn

# 2. /etc/turnserver.conf
listening-port=3478
tls-listening-port=5349

# Credenciales efímeras: el usuario es la hora de caducidad y la contraseña
# se deriva del secreto compartido. Así no hay una contraseña fija en el JS.
use-auth-secret
static-auth-secret=REEMPLAZA_ESTE_SECRETO

realm=ryvak.gg
external-ip=TU.IP.PUBLICA

# TLS en el 5349: desde una página https, un TURN sin cifrar lo bloquean
# algunos navegadores.
cert=/etc/letsencrypt/live/turn.ryvak.gg/fullchain.pem
pkey=/etc/letsencrypt/live/turn.ryvak.gg/privkey.pem

# Rango de puertos que reenvía.
min-port=49152
max-port=49200

fingerprint
no-multicast-peers
```

```bash
# 3. abrir en el firewall: 3478/tcp+udp, 5349/tcp, 49152-49200/udp
systemctl enable --now coturn
```

---

## 4. Conectarlo a la app (TURN propio)

```
VITE_TURN_URL=turns:turn.ryvak.gg:5349
VITE_TURN_USERNAME=<usuario efímero>
VITE_TURN_CREDENTIAL=<contraseña derivada>
```

Con `use-auth-secret`, el usuario y la contraseña no son fijos:

```
username   = <expiración unix, p.ej. 1795999999>
credential = base64(HMAC-SHA1(static-auth-secret, username))
```

Eso lo tiene que generar el backend al pedir la configuración ICE, **no** ir
escrito en el bundle: si la contraseña está en el JS, cualquiera la usa y el
tráfico corre por tu cuenta.

> **Estado actual:** la app lee las tres variables de entorno. Generar las
> credenciales efímeras en el servidor es el siguiente paso; mientras tanto se
> usan las credenciales estáticas de coturn, que funcionan pero no rotan.

---

## 5. Comprobar que funciona

```bash
# El servicio responde
curl -s "https://turn.ryvak.gg:5349" ; echo

# Prueba real de asignación (necesita el paquete `turnutils`)
turnutils_uclient -u USUARIO -w CONTRASENA turn.ryvak.gg
# si imprime "allocate" y "success", el TURN reparte direcciones
```

En la app: dos personas, una en datos móviles y otra en wifi. En la consola se
ve `relay` en el tipo de candidato cuando la conexión va por TURN:

```js
pc.getStats().then((s) => s.forEach((r) => {
  if (r.type === 'candidate-pair' && r.nominated) console.log(r);
}));
```

Si el candidato elegido es `relay`, **está usando el TURN**. Si es `host` o
`srflx`, la conexión es directa (mejor: menos latencia).

---

## 6. Coste

Solo se paga cuando alguien lo necesita: entre dos redes domésticas, los
paquetes van directos y el TURN no se toca.

Una llamada de voz son ~32 kbps por sentido. Diez personas conectadas por TURN
durante una hora: unos 280 MB. Un VPS pequeño (1 vCPU, 1 GB) aguanta decenas de
llamadas; lo que se agota antes es el ancho de banda, no la CPU.

---

## 7. Lo que el TURN **no** resuelve

- **Salas grandes.** Con 6 personas en malla, cada uno sube su audio 5 veces.
  El TURN no cambia eso. Para eso hace falta un SFU de verdad (ver más abajo).
- **Latencia.** Un paquete que va por TURN recorre más camino. Es el precio de
  poder conectar.
- **Firewalls que bloquean también el 443.** Si el TURN no escucha en el 443,
  hay redes donde no entra. Configurar `turns:...:443` cuando sea posible.

---

## 8. El SFU del repo no transporta audio

`server/sfu.mjs` reenvía SDP y candidatos ICE entre navegadores, pero **no toca
media**: no abre ningún `MediaStream`, no habla RTP ni DTLS-SRTP. Es un relé de
señalización, no un SFU. Poner `VITE_SFU_URL` apuntando ahí no mejora la voz y
añade un salto de 8 segundos antes de caer a la malla.

Para salas de más de 4 personas hacen falta dos cosas que un archivo de Node no
da:

- Un servidor con WebRTC nativo (mediasoup, LiveKit, Janus) que **termine** las
  conexiones y reenvíe el audio.
- Alguien que lo mantenga: certificados, escalado, grabación si se quiere.

Mientras eso no exista, la app usa la malla, que con TURN funciona bien hasta 4
personas. El límite es honesto y está documentado en la interfaz.
