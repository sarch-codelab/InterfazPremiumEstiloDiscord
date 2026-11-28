# Autenticación: guía paso a paso

Respuesta corta a tu pregunta: **no necesitas Google Cloud**. Y **no uses el portal de
InfiniHon** para esto todavía. Te explico por qué y qué hacer en su lugar.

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
| **Discord** | Client ID en Discord Dev Portal | **La más inteligente**: tu competencia pone el botón y tú le quitas el usuario |

> **Discord como proveedor de login es una jugada fuerte**: la persona ya tiene cuenta ahí, ve
> el botón, entra en un clic. No tienes que convencerla de crear otra contraseña; ya está dentro
> de tu producto.

## 2. Por qué no reutilizar InfiniHon

`infinihon.vercel.app` es un portal distinto, con su propio proyecto de Supabase, enlazado a
`portal-pilot.vercel.app` como origen permitido. Si lo apuntas a esta app:

- Los usuarios del chat caerían en el mismo sistema de autenticación que tu ERP.
- Habría que añadir un origen más a la lista de redirects del portal de la empresa.
- Un fallo de auth en la demo afectaría al acceso corporativo.

**Recomendación:** proyecto de Supabase propio y separado (`nexo-gaming`). Cuesta $0 y aísla
el riesgo. Cuando el producto tenga usuarios reales, se decide si se unifica la marca.

## 3. Configuración mínima (5 minutos)

```bash
cp .env.example .env
```

**En Supabase → Authentication → Providers:**

| Proveedor | Configuración |
|---|---|
| **Email** | Activado. Para probar rápido: desactiva *Confirm email* (luego lo vuelves a activar) |
| **Google** | Client ID + Secret de Google Cloud Console |
| **Discord** | Client ID + Secret de Discord Developer Portal |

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
