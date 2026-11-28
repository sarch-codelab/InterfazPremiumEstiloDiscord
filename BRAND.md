# Marca RYVAK

Cómo está construido el logo y por qué, para que cualquier cambio futuro no
rompa la coherencia.

---

## El logo

El diseño original es un PNG de 1200×164 con la palabra **RYVAK** en una
tipografía geométrica ancha, de esquinas vivas, con un triángulo verde ácido
dentro de la **A**.

Tiene dos piezas con color propio:

| Pieza | Color | Hereda color |
| --- | --- | --- |
| Letras | gris claro | Sí (`currentColor`) |
| Triángulo de la A | verde ácido `#A3F51E` | No, fijo |

## Por qué está vectorizado

El PNG se ve aceptable a 1200 px y borroso a 30 px, que es justo el tamaño de
la barra de navegación. En pantallas retina, peor. Además pesa 136 KB, más que
toda la landing junta.

`src/assets/brand/wordmark.svg` es el mismo logo trazado a curvas: **5.4 KB**,
nítido a cualquier tamaño y recoloreable con CSS.

## Cómo está hecho

`scripts/trace-logo.mjs` reproduce el proceso:

1. **Separar las piezas.** El triángulo ocupa un rectángulo conocido
   (`x 789..872, y 108..164`) y dentro de él el canal rojo es casi cero, porque
   el verde tiene R bajo. Así se separa por geometría y canal, no por umbral de
   tono, que cambiaría con cada recompresión.
2. **Trazar** cada pieza con potrace. `alphaMax: 1` mantiene las esquinas
   rectas: es una tipografía geométrica, no redondeada.
3. **Unir** ambas en un SVG con el mismo `viewBox` del original, con el
   triángulo en `currentColor`-exento y desplazado a su sitio.

```bash
npm run trace:logo
```

### Trampa 1: la polaridad (la que de verdad rompe el logo)

Potrace traza los píxeles **oscuros** de la imagen que recibe. Las máscaras de
ImageMagick se construyen con el motivo en blanco sobre negro, así que hay que
**negarlas antes de trazar**. Si se olvida, potrace traza el marco completo y
las letras quedan como agujeros: al pintarlo del color del texto sale un
rectángulo macizo.

Lo peligroso es que sobre un fondo oscuro ese resultado **parece** el logo
(letras claras sobre negro). Solo se descubre renderizando sobre un color
chillón o muestreando píxeles. Por eso el script se autoverifica: renderiza el
SVG, mira seis píxeles conocidos y aborta con código 1 si no coinciden.

```bash
npm run trace:logo     # incluye la verificación
RYVAK_SKIP_VERIFY=1 node scripts/trace-logo.mjs   # solo si sabes lo que haces
```

### Trampa 2: `fill-rule="evenodd"` también es obligatorio

El contorno exterior que emite potrace cubre la máscara entera. Con el relleno
por defecto (`nonzero`) esa silueta tapa los agujeros y el logo sale como un
bloque. Las dos trampas juntas fueron el fallo original: el `evenodd` disimulaba
la polaridad invertida, así que el SVG parecía bien y estaba doblemente mal.

## Dónde se usa

| Sitio | Forma | Por qué |
| --- | --- | --- |
| Nav de la landing | SVG inline | Hereda `currentColor`, cambia con el tema |
| Footer de la landing | SVG inline | Igual, a 16 px |
| App: `LogoWordmark` | SVG inline en React | Un solo elemento, sin petición extra |
| App: `LogoMark` | PNG | Es el símbolo; ya está en 192/512 px |
| Iconos PWA | PNG | Requisito del manifiesto |

## Reglas

- **No escribir "RYVAK" con Space Grotesk** para representar el logo. Se
  parecía, pero no era el logo. Space Grotesk es la tipografía de la interfaz,
  no del logotipo.
- **No deformar**: la proporción es 1200:164 (7.3:1). El CSS usa
  `width: auto` con `height` fijo.
- **El símbolo funciona sin el nombre** (requisito de identidad). Por eso
  `LogoMark` nunca lleva texto pegado.
- **El triángulo nunca cambia de color.** Es el acento de la marca.

## Si el logo cambia

El usuario avisó que el logo podría cambiar. Para reemplazarlo:

1. Guardar el PNG nuevo en `src/assets/brand/wordmark.png`.
2. Ajustar el rectángulo `TRI` al principio de `scripts/trace-logo.mjs` si el
   triángulo se movió.
3. `npm run trace:logo`.
4. Verificar que el SVG se vea bien **sobre fondo oscuro** antes de commitear.
