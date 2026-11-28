# Vercel — desplegado y verificado

**Estado: EN VIVO.** Producción `READY`, promovida.

```
https://ryvak-app.vercel.app        landing (raíz)
https://ryvak-app.vercel.app/app/   la aplicación
```

| Dato | Valor |
| --- | --- |
| Proyecto | `ryvak` · `prj_orNVBxpkLPWGQOMB7BgWVQvUu9zB` |
| Equipo | `0501201003127-1230's projects` |
| Repo conectado | `sarch-codelab/InterfazPremiumEstiloDiscord` → rama `main` |
| Despliegue | `dpl_CpewpE5iPRuunyG92LbavU3DGq2b` |
| Commit | `faba02c` |
| Región | `iad1` (Washington D.C.) |
| Node | 26.x |
| Plan | Hobby |

## Dominios

`ryvak.vercel.app` **pertenece a otra cuenta de Vercel**, por eso el proyecto
nació con el relleno automático `ryvak-lake`. Ahora tiene tres alias de marca:

| Dominio | Rol |
| --- | --- |
| **`ryvak-app.vercel.app`** | **el principal**: corto, claro y con guion, que es lo que la gente escribe |
| `ryvakapp.vercel.app` | alternativa sin guion, por si alguien la teclea así |
| `ryvak-gg.vercel.app` | variante gaming |

Los tres sirven el mismo sitio. Elige uno y dilo en la landing.

**`ryvak.gg` no se puede usar**: está registrado a nombre de otra persona
(apunta a servidores de un registrador del Reino Unido). Un dominio propio de
verdad requiere comprarlo; los `.gg` rondan los $50–70 al año.

## Qué confirmó el build

```
✓ 1779 modules transformed
  App: 4 archivos referenciados, todos en su sitio
✓ Landing publicada en la raíz (dist/index.html)
  App en /app/ · 13 referencias revisadas
  Assets de la landing: todos presentes
  Peso de la landing: 37.0 KB
Build Completed in /vercel/output [1m]
Deployment completed
```

Es exactamente el mismo postbuild que corre en local: si faltara un asset,
el build habría fallado antes de publicar.

11–17 s de build en Vercel. La siguiente vez que se haga push a `main`,
redespliega solo.

---

## Pendiente: variables de entorno

Ahora mismo la app corre en **modo local**: mensajes, LFG, torneos, ajustes y
voz con micrófono funcionan; el login con Discord está apagado porque no hay
proyecto de Supabase de RYVAK.

Cuando ese proyecto exista, hay que añadir en Vercel
(**Settings → Environment Variables**, entorno Production):

| Variable | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://xxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | la llave `publishable` / `anon` |

Después: **Redeploy** (las `VITE_` se hornean en el build; sin redesplegar no
cambian nada).

`VITE_SFU_URL` **no** se pone con `/sfu` en Vercel: ese valor solo existe en el
proxy de desarrollo. Si algún día hay SFU desplegado, va la `wss://` absoluta.

---

## Comprobaciones que no pude hacer desde el sandbox

Este entorno solo tiene salida a GitHub, npm y PyPI. **No llego a
`ryvak-app.vercel.app`**, así que las últimas comprobaciones son tuyas, desde
tu navegador:

1. Abre <https://ryvak-app.vercel.app/> → debe salir la landing de RYVAK.
2. Abre <https://ryvak-app.vercel.app/app/> → debe cargar la app, no una
   pantalla en blanco.
3. Consola del navegador (F12) → sin errores 404.
4. Ajustes → Cuenta → debe decir **"Modo local (sin servidor)"**.

Si algo falla, dime el síntoma exacto y lo corrijo.

---

## Si algo se rompe

| Síntoma | Causa |
| --- | --- |
| `/app/` en blanco | Falta un asset; el build habría fallado, mira el log |
| 404 al recargar `/app/...` | `vercel.json` fuera de la raíz del repo |
| La landing sale sin estilos | Se abrió `/landing.html` en vez de `/` |
| El login no aparece | Normal sin `VITE_SUPABASE_*` |
