# Autenticación: guía paso a paso

Respuesta corta: **no necesitas Google Cloud**, y el proyecto de Supabase de InfiniHon
**no se toca**. RYVAK va con su propia base. Abajo está el paso a paso.

> **Estado comprobado (este repo):** la cuenta de Supabase conectada solo tiene
> el proyecto `portal pilot app` (`ugadesptdtbrzczxjtdx`), que es el ERP de producción.
> **No existe todavía un proyecto de RYVAK**, y el `.env` no tiene credenciales.
> Consecuencia: el login está apagado por diseño y la app va en modo local.
> Eso no es un fallo de sesión; es que aún no hay servidor de cuentas.
>
> **El tope de planes gratis de la organización está lleno** (2 proyectos). Crear
> el de RYVAK requiere liberar un cupo, o conectar otra cuenta de Supabase que
> tenga espacio. Mientras tanto, el ERP no se toca.
>
> **La cuenta de Supabase conectada en Arena corresponde a otra persona
> (sarch-codelab).** Para trabajar con la tuya hay que desconectar ese conector
> desde el panel de apps de Arena y conectar el tuyo; no se puede cambiar desde
> la conversación.

---

## 1. Por qué no hace falta Google Cloud

Lo que tienes en `infinihon.vercel.app/auth` es un portal de acceso propio (Google + Microsoft +
correo). Para montar la auth de *esta* app no necesitas crear credenciales de OAuth a mano en
Google Cloud: **Supabase ya te da los botones de Google y Discord** con solo pegar un Client ID
y un Secret, y funciona con una configuración de 5 minutos.

Google Cloud solo entraría si quisieras un flujo OAuth totalmente propio, y eso es trabajo
de más para la etapa en la que estás.

| Opción | Qué cuesta | Cuándo usarla |
|---|---|---|
| **Email + contraseña** | 0 config | Ya funciona. Sirve para probar hoy |
| **Enlace mágico** | 0 config | Cero contraseñas, ideal para gamers |
| **Google** | Client ID en Google Cloud (10 min) | Cuando quieras conversión real |
| **Discord** | Client ID en Discord Dev Portal | **La prioritaria en RYVAK** ✅ |

### Por qué Discord va primero en RYVAK

La persona ya tiene cuenta ahí, ve el botón, entra en un clic. No hay que convencerla de crear
otra contraseña. El logo de Discord se respeta en su azul de marca: es un **proveedor**, no una
acción del producto.

El flujo es exactamente el que ya conoce:

1. Toca **Continuar con Discord**.
2. Autoriza en Discord (una pantalla, dos clics).
3. Vuelve a RYVAK ya con sesión.

### Configurar Discord (10 minutos)

1. [discord.com/developers/applications](https://discord.com/developers/applications) → *New Application*
2. **OAuth2** → copia *Client ID* y *Client Secret*
3. En *Redirects*, añade: `https://<tu-proyecto>.supabase.co/auth/v1/callback`
4. En Supabase → Authentication → Providers → **Discord**: pega ID y Secret
5. Activa los scopes `identify` y `email`

> El secreto de Discord **solo** vive en Supabase. Nunca en el frontend ni en el repo.

## 2. Por qué RYVAK usa un Supabase propio

`infinihon.vercel.app` tiene su propio proyecto de Supabase (distinto del de Portal Pilot).
Compartirlo con RYVAK traería tres problemas:

- **Mezcla de identidades**: los jugadores de RYVAK y el personal de InfiniHon acabarían en el
  mismo `auth.users`. Un usuario del chat podría intentar entrar al portal corporativo.
- **Redirects compartidos**: habría que meter los dominios de RYVAK en la lista de URLs
  permitidas de InfiniHon, abriendo superficie de ataque.
- **Un fallo de RYVAK rompería InfiniHon**: si algo se desconfigura en la demo, se cae el
  acceso de la empresa.

**Decisión:** proyecto `ryvak` independiente. Cuesta $0 y aísla el riesgo por completo. Si
mañana RYVAK necesita SSO corporativo, se habla entonces.

## 3. Configuración mínima (5 minutos)

```bash
cp .env.example .env
```

**En Supabase → Authentication → Providers:**

| Proveedor | Configuración |
|---|---|
| **Discord** | El único social. Client ID + Secret de Discord Developer Portal |
| **Email** | Opcional, para pruebas internas. Desactiva *Confirm email* mientras pruebas |

**Google no se usa.** Se retiró a propósito: menos botones y el público objetivo
no lo pide. Si algún día vuelve, es una línea en `AuthDialog.tsx` y otra en el panel.

**En Authentication → URL Configuration:**

- *Site URL*: `http://localhost:5173`
- *Redirect URLs*: `http://localhost:5173/**`

Cuando lo publiques, añade el dominio de producción a la vez (Vercel, Netlify, Cloudflare Pages).

## 4. El orden correcto para probar

1. **Solo email**: verifica que registrarse y entrar funciona. Sin proveedores externos.
2. **Añade Discord**: es el que más van a usar tus usuarios.
3. **Añade Google**: para quien no quiera dar su cuenta de Discord.

No configures los tres a la vez: si algo falla no sabrás cuál es.

## 5. Seguridad que ya viene puesta

- **RLS activado en todas las tablas** (`supabase/schema.sql`). Sin esto, la llave `anon` deja
  leer todo. Es el error más común y el más grave.
- **La llave `anon` es pública por diseño**; la que nunca debe salir de Supabase es la
  `service_role`. Esta app no la usa en ningún sitio.
- **El perfil se crea solo** con un trigger al registrarse, con handle único garantizado.
- **Menores**: la app trae un modo con protecciones reforzadas. La verificación de edad real
  (documento o tarjeta) es un paso posterior y requiere un proveedor externo.

> Un detalle legal importante: si vas a abrir esto en LATAM a menores, la edad mínima y el
> consentimiento parental **cambian por país** (13 en varios, 14 en otros). Antes de abrir el
> registro público conviene fijar una política y publicarla. La demanda de Florida contra
> Discord justamente atacó la falta de verificación de edad.

## 6. Cuando tengas el Supabase nuevo

1. Ejecuta `supabase/schema.sql` en el SQL Editor.
2. Rellena `.env`.
3. `npm run dev`.
4. Ajustes → *Cuenta y Sync* → debe decir **Conectado a Supabase**.
5. Abre dos navegadores, regístrate en cada uno y habla en el mismo canal: los mensajes deben
   aparecer en el otro **sin recargar**.

Si el paso 5 funciona, el backend está bien montado.

---

## Lo que falta después

La app ya tiene el cliente de auth y de mensajes listo. Lo que todavía no está conectado a
Supabase son las **secciones gamer** (LFG, torneos, seguridad): hoy viven en localStorage con
sus tablas ya creadas en el esquema. Conectarlas es el siguiente paso natural, y el esquema ya
está preparado para ello.
