# Pull requests en este proyecto

> Léelo antes de usar `gh pr edit` o `gh pr create --body "..."`.

---

## El problema

El `gh` instalado aquí es **2.23.0 (2023)**. Dos fallos, los dos silenciosos:

### 1. `gh pr edit` no edita nada

Su consulta GraphQL pide `projectCards`. GitHub retiró Projects clásico, así que
la petición devuelve `errors` y `gh` sale con **código 1** sin haber cambiado
nada. Lo que imprime parece un aviso informativo:

```
GraphQL: Projects (classic) is being deprecated ... (repository.pullRequest.projectCards)
```

Es un fallo. El PR queda intacto.

### 2. `gh pr create --body "texto"` se come el texto

Los backticks dentro de las comillas dobles son **sustitución de comandos** en
bash. Un cuerpo con `` `self-start` `` o `` `text-2xl` `` llega mutilado, y el
propio comando puede fallar con `command not found` sin que se note.

---

## La solución

`scripts/gh-pr.mjs`, por la API REST y leyendo el cuerpo de un archivo:

```bash
# Editar la descripción (el cuerpo va en un archivo, con backticks y todo)
node scripts/gh-pr.mjs edit 20 --body-file pr.md

# Crear
node scripts/gh-pr.mjs create --title "Título" --body-file pr.md --base main

# Ver, comentar, fusionar
node scripts/gh-pr.mjs view 20
node scripts/gh-pr.mjs comment 20 --body-file comentario.md
node scripts/gh-pr.mjs merge 20 --method squash
```

`--body-file -` lee de la entrada estándar.

Tras cada `edit`, el script **lee la respuesta de la API y compara**: si el
cuerpo devuelto no es el enviado, falla. No se fía del 200.

### Por qué no `gh` actualizado

El binario nuevo (2.106) solo está en `release-assets.githubusercontent.com`,
que **no es accesible** desde este entorno. `api.github.com` sí lo es, y de ahí
sale el JSON de la release, pero no el `.tar.gz`. Por eso la herramienta es un
script propio y no una versión nueva de `gh`.

---

## Reglas al escribir descripciones

1. **El cuerpo va en un archivo.** Nunca en `--body` con comillas dobles.
2. **Nada de plantillas con backticks** pasadas por bash.
3. **Verificar después de editar**: `node scripts/gh-pr.mjs view <n>`.

---

## Lo que sí funciona de `gh` 2.23

| Comando | Estado |
| --- | --- |
| `gh pr create` (sin `--body`) | ✅ |
| `gh pr merge` | ✅ |
| `gh pr view` | ✅ |
| `gh pr list` | ✅ |
| `gh api` | ✅ (por eso el script puede hablar con la API) |
| `gh pr edit` | ❌ roto por `projectCards` |
| `gh pr create --body "..."` | ⚠️ rompe si hay backticks |
