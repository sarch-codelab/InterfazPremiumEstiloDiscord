# RYVAK vs. Discord — comparativa con datos

Fecha: 28/11/2026 · Base: lo que RYVAK tiene **hoy** en producción (`ryvak-app.vercel.app`) y lo que la gente
de verdad dice de Discord en Reddit, Trustpilot, foros oficiales y medios.

Las quejas de Discord están citadas con fuente. Lo de RYVAK está comprobado en el código y en la base, no
de memoria: cada ✅ y cada ❌ de abajo sale de una lectura del repositorio o de una consulta a Supabase.

---

## 1. El resumen en una frase

Discord no está perdiendo gente porque le falten funciones. Está perdiendo gente porque **cambia cosas que
ya funcionaban sin devolverlas**, **cobra por lo básico**, **prioriza el negocio sobre el arreglo** y **no
tiene a quién reclamarle**. RYVAK no puede ganarles en catálogo de funciones; sí en las cuatro cosas esas.

Ese es el terreno de juego, y hay una quinta: **confiabilidad**. Es donde RYVAK está peor hoy y donde más
duele, porque las funciones «de más» se perdonan y las de base, no.

---

## 2. Lo que la gente odia de Discord (con fuente)

| # | Queja | Evidencia | ¿Aplica a RYVAK? |
|---|-------|-----------|------------------|
| 1 | **El rediseño de marzo 2025** «universalmente odiado»: iconos de servidor diminutos sin opción de tamaño, elementos desalineados, caja de mensaje descentrada, sin vuelta atrás | Trustpilot 1,7/5 (399 reseñas, 55 % de 1 estrella); petición en Change.org; [análisis del rediseño](https://medium.com/@negi28.sumit/discords-march-2025-ui-overhaul-loved-or-hated-fff69f5eaebe) | ✅ No aplica: RYVAK no ha cambiado su interfaz en producción y la densidad está a mano |
| 2 | **Rediseño móvil que empeora el acceso**: lista de miembros detrás de un gesto, más toques para lo mismo, sin opción de volver al diseño anterior | [r/technology](https://www.reddit.com/r/technology/comments/18d6vzu/discord_users_are_cancelling_their_nitro_after/) y [foro oficial](https://support.discord.com/hc/en-us/community/posts/21419816760343-Mobile-UI-is-horrible-And-it-keeps-getting-WORSE) | ✅ RYVAK conserva el gesto y no ha cambiado la navegación |
| 3 | **Rendimiento**: consumo de RAM en reposo, arranque lento, sobrecalentamiento en iPhone | [r/discordapp](https://www.reddit.com/r/discordapp/comments/1jkzdqu/me_and_my_friends_are_now_forced_to_stop_using/) | ⚠️ **Necesita números**: RYVAK no se ha medido nunca (ver §5) |
| 4 | **Nitro empujado en la cara**: botón de regalo en el compositor, temas bloqueados, funciones que antes eran gratis | [r/discordapp «pushing Nitro»](https://www.reddit.com/r/discordapp/comments/1b8owpq/discord_pushing_nitro_disappointing_design/) | ✅ RYVAK no cobra nada y no tiene ningún «desbloquear con premium» |
| 5 | **Compresión de imagen aun pagando**: subes un 4K y sale borroso | [r/discordapp](https://www.reddit.com/r/discordapp/comments/1iqvr84/so_everyone_complains_what_discord_adds_what_do/) | ✅ RYVAK conserva el GIF animado y ahora también lo conserva al venir de un enlace (arreglo de esta semana) |
| 6 | **Sin soporte humano**: bots que cierran tickets, cuentas bloqueadas por el filtro antispam, sin apelación | [Trustpilot](https://www.trustpilot.com/review/discordapp.com) | ⚠️ RYVAK tampoco tiene soporte; la diferencia es que no hay nada que perder todavía |
| 7 | **Baneos automáticos sin explicación** que arrastran a amigos y servidores enteros | Trustpilot, reseñas de 2025-2026 | — RYVAK no tiene moderación global; no es comparable todavía |
| 8 | **Privacidad**: datos recogidos (IP, dispositivos, actividad), escaneo de procesos del PC, multa de la CNIL | Trustpilot + sanciones públicas | ✅ RYVAK guarda lo mínimo: perfil, espacios, canales, mensajes |
| 9 | **Servidores limitados a 100/200** y mejoras (boosts) caras con poco beneficio | r/discordapp, r/technology | ✅ RYVAK no limita el número de espacios |
| 10 | **No se puede exportar nada**: tu comunidad y tus mensajes no salen de Discord | hilos de salida 2025-2026 | ❌ **RYVAK tampoco exporta hoy** — ver §4 |

---

## 3. Lo que Discord hace mejor que RYVAK (sin adornos)

Esto es lo incómodo y es lo que hay:

| Función | Discord | RYVAK hoy | Consecuencia |
|---|---|---|---|
| **Reacciones** | Persisten, las ve todo el mundo | ✅ **Ya persistidas** (PR #40): se escriben en `nx_reactions`, se cargan al abrir y el servidor manda sobre una lista vacía | Resuelto. Antes solo existían en tu navegador y recargar las borraba |
| **Buscar en mensajes** | Buscador por servidor/canal con filtros | Solo se buscan miembros y conversaciones | En un canal con 300 mensajes, encontrar algo es bajar a mano |
| **Responder / citar** | Cita con salto al original | No existe | En conversaciones cruzadas se pierde el hilo |
| **Fijados (pins)** | Mensajes fijados por canal | No existe | Lo importante se pierde hacia arriba |
| **Hilos** | Conversaciones dentro del canal | No existe | Tema aparte = canal aparte, que ensucia |
| **Escribiendo…** | «X está escribiendo» | No existe | No se sabe si el otro está ahí |
| **Emoji picker** | Todos los emojis + los del servidor | Solo se reacciona con 👍 desde el menú | Reacciones pobres |
| **Silenciar canal/servidor** | Control por canal, con duración | No existe (solo silencio del sonido en ajustes) | Avisos que no se pueden apagar por sitio |
| **Exportar tus datos** | Tampoco (y es una queja fuerte) | Tampoco | Oportunidad de diferenciarse, no deuda |
| **Ecosistema** | Bots, apps, webhooks, integraciones | Nada | No se compite aquí; no hace falta |

Ordenado por lo que más se nota con **dos personas en un canal**, que es el caso real de RYVAK ahora:
1. Reacciones que no se guardan.
2. No se puede buscar en el historial.
3. No se puede responder a un mensaje concreto.

---

## 4. Donde RYVAK puede ganar de verdad

No es una lista de deseos: cada punto sale de una queja citada de Discord y de algo que RYVAK **ya** tiene
o puede tener sin reescribir nada.

### 4.1 Que nada de lo que funciona desaparezca
Discord cambió la interfaz y **no dejó volver** («mi única queja es que quitaron la opción de volver al
diseño anterior»). La lección no es «no cambies»: es **cambia sin romper y deja elegir**.
→ **Concreto:** un ajuste de densidad (compacta/cómoda) en Ajustes → Apariencia, y una regla de producto:
lo que se cambia, se puede deshacer.

### 4.2 Rendimiento medido y público
Es la queja nº3 y es imposible de discutir: RAM en reposo, tiempo hasta poder escribir, peso de la app.
→ **Concreto:** página `/rendimiento` con cifras reales sacadas de esta app (ya existe un
`PerformanceView` interno al que le falta publicar números) y un presupuesto en el build: si el bundle
crece por encima de X, se ve en el PR.

### 4.3 Tus datos son tuyos
Ni Discord ni RYVAK exportan hoy. Es la queja que más crece cuando alguien se cansa.
→ **Concreto:** «Ajustes → Cuenta y Sync → Descargar mis datos» que genere un JSON con perfil, espacios,
canales y mensajes **de los espacios donde eres dueño**. Es un botón, no un proyecto, y es un titular.

### 4.4 Nunca vender lo básico
RYVAK no tiene premium y no debería tener uno que recorte lo que hoy se da: reacciones, buscar, adjuntos.
Si algún día hay plan de pago, que sea por **más**, nunca por quitar.
→ **Concreto:** regla escrita en el README y en el CLAUDE.md del repo para que no se rompa por descuido.

### 4.5 No empeorar el móvil
El rediseño móvil de Discord es la queja más repetida. RYVAK ya tiene menú móvil por pestañas.
→ **Concreto:** cuando se toque el móvil, prueba con el ancho real (375 px) en cada cambio; hoy hay
pruebas de la app a ese ancho pero no de las pantallas nuevas (ajustes, invitaciones).

### 4.6 Decir la verdad cuando algo falla
Discord cierra tickets con bots. RYVAK ya hace algo que Discord no: cuando un espacio no se puede cargar o
una invitación caducó, **lo dice con el motivo** (es lo que arreglamos esta semana). Mantener ese criterio
es una ventaja de producto, no un detalle.

---

## 5. Lo que RYVAK **no** puede presumir todavía

Para no mentirnos:

- ~~No hay números de rendimiento.~~ **Ya los hay** (ver §5b): medidos en Chrome real dentro de Vercel.
- **No hay soporte.** Si alguien pierde su cuenta hoy, no hay a quién escribir. Con dos cuentas da igual;
  con doscientas, no.
- **La base está sin probar con volumen.** Todas las políticas y consultas se han probado con un puñado de
  filas. Un servidor con 10 000 mensajes puede revelar lentitud en `fetch` sin paginación.
- **Sin paginación de mensajes.** Se traen los mensajes del canal de golpe; a partir de cierto tamaño eso
  se nota al abrir.
- **Mobile es una app web.** Funciona, pero no es una app nativa; la batería y el arranque no son los de una.

---

## 5b. Números reales de RYVAK (medidos, no estimados)

Medición propia con `/api/rendimiento`: Chromium 158 abierto dentro de una función de Vercel, contra
`ryvak-gg.vercel.app/app/`. **Son cifras de servidor y sin throttling de red ni CPU**, así que un móvil
en 4G tardará más; sirven de suelo, no de techo.

| Métrica | Escritorio (1440 px) | Móvil (375 px) |
|---|---|---|
| De la petición a la primera interacción | **1000 ms** | **763 ms** |
| TTFB | 2 ms | 21 ms |
| Primer pintado | 304 ms | 96 ms |
| Primer contenido pintado (FCP) | 364 ms | **160 ms** |
| `DOMContentLoaded` | 289 ms | 81 ms |
| Carga completa | 300 ms | 94 ms |
| Heap de JS | 10 MB | 10 MB |
| Nodos en el DOM | 160 | 397 |
| Listeners de eventos | 160 | 474 |
| Peticiones | 7 | 7 |

Bundle real: **222 KB gzip** (788 KB sin comprimir) en un solo archivo.

Lectura honesta de los números:

- **FCP 160-364 ms es bueno.** Un chat como Discord tarda del orden de segundos en arrancar en un portátil
  medio; aquí la primera pintura está por debajo de 400 ms.
- **1000 ms hasta poder interactuar en escritorio es el número a bajar**, y no es del render: es la espera
  a que el bundle (222 KB gzip) se descargue y evalúe. Candidatos: dividir el bundle y cargar Ajustes,
  perfil, ajustes del servidor y vistas de juego bajo demanda.
- **`transferKb: 0`** no significa que no baje nada: son peticiones servidas de caché o sin `transferSize`
  (por ejemplo, las del propio CDP). Conviene no citarlo hasta arreglar esa medición.
- **474 listeners en móvil vs 160 en escritorio** es sospechoso: en móvil se montan paneles que en
  escritorio no. Merece una mirada antes de que crezca.
- **10 MB de heap y 397 nodos** es un orden de magnitud por debajo de una app de chat típica. Ahí sí se
  puede decir, con números, que RYVAK es ligero.

## 5c. Lo que ya está, tras el PR #41

| Función | Estado | Nota |
|---|---|---|
| Reacciones que se guardan | ✅ | Tabla `nx_reactions`, RLS cerrada (PR #40) |
| Reacciones **en vivo** | ✅ | Estaba publicada la tabla y nadie escuchaba: ahora sí, con `replica identity full` |
| Historial sin tope | ✅ | Antes se cortaba en 50 y el mensaje 51 no existía para la app |
| «Escribiendo…» | ✅ | Canal efímero, caduca solo si el otro cierra la pestaña |
| Buscador de mensajes | ✅ | `ilike` con `%` y `_` escapados, salto al resultado |
| Medición de rendimiento | ✅ | `/api/rendimiento`, con Chromium real |

Ninguna de estas cuatro es «una función nueva que prometemos»: las cuatro estaban
a medias y se cerraron mirando el código y la base, no la lista de deseos.

## 6. Plan propuesto, por orden de retorno

| Prioridad | Qué | Por qué ahora | Tamaño estimado |
|---|---|---|---|
| ~~1~~ | ~~Persistir reacciones en `nx_reactions`~~ | ✅ **Hecho** (PR #40), con las políticas de lectura y escritura cerradas | — |
| ~~2~~ | ~~Buscador de mensajes en el canal~~ | ✅ **Hecho** (PR #41): busca en la base, no solo en lo cargado | — |
| ~~—~~ | ~~Reacciones en vivo y «escribiendo…»~~ | ✅ **Hecho** (PR #41): no estaban en el plan y eran huecos iguales | — |
| **3** | Responder a un mensaje (cita con salto) | Sin esto, dos conversaciones a la vez son ilegibles | 1 sesión |
| **4** | Exportar mis datos (JSON) | Nadie más lo hace; titular fácil y honesto | 1 sesión |
| **5** | Silenciar canal/espacio | Ruido y control; hoy no hay forma de apagar un canal | 1 sesión |
| **6** | Pins de canal | Barato una vez que exista la cita | 1 sesión |
| **7** | Densidad de interfaz (compacta/cómoda) | Respuesta directa a la queja del rediseño de Discord | ½ sesión |
| **8** | Dividir el bundle (1000 ms → objetivo < 600 ms) | Es el único número flojo de la medición propia | 1-2 sesiones |
| ~~9~~ | ~~Paginación de mensajes~~ | ✅ **Hecho** (PR #41): «cargar anteriores» pide a la base, sin tope de 50 | — |

Lo que **no** haría: bots, webhooks, hilos, tienda, nada de pago. Se compite en confianza y en lo básico
bien hecho, no en catálogo.

---

## 7. Una frase para la landing

> «Discord cambió tu espacio sin preguntarte. RYVAK te deja ver los mensajes, las reacciones y los datos
> que son tuyos — y si algo falla, te dice por qué.»

Se puede sostener con lo que hay hoy: las reacciones ya se guardan y la medición propia da **222 KB gzip,
FCP por debajo de 400 ms y 10 MB de heap**. Los números concretos se citan solo cuando la medición está
hecha (ver §5b), no de memoria.
