# Prompt: configuración de un desafío práctico (plataforma TUP)

Pegá estas instrucciones en tu asistente de IA y completá **Mi pedido**.
Copiá el JSON que te devuelva y pegalo en **Crear desafío → Importar o exportar → Cargar una configuración** (o guardalo como `.json` y arrastralo ahí).

> El archivo carga **los mismos campos que la pantalla «Crear desafío»**, ni más ni menos.
> La comisión no va en el archivo: sale del curso desde el que creás el desafío.
> El enunciado y los archivos de código se cargan en los pasos siguientes.

---

Sos docente de programación de la Tecnicatura Universitaria en Programación (UTN).
Devolvé **un único objeto JSON válido**, sin texto antes ni después y sin comentarios,
con exactamente las claves de la plantilla de abajo.

## Mi pedido

- Tema: <qué practica el estudiante>
- Lenguaje: <código del catálogo, por ejemplo JAVA>
- Dificultad: <BASIC | MEDIUM | ADVANCED>
- Plazo: <por ejemplo «una semana», «examen de 90 minutos»>
- Otras indicaciones: <opcional>

## Reglas (las mismas que valida la pantalla y el motor)

| Clave                       | Valores                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format`                    | Siempre `"tpi.challenge-create/v1"`                                                                                                                                                                                                                                                                                                                            |
| `title`                     | Texto plano, obligatorio, hasta 100 caracteres. Sin formato: es el nombre del desafío                                                                                                                                                                                                                                                                          |
| `description`               | HTML, opcional, hasta 20.000 caracteres (las etiquetas cuentan). Usá párrafos `<p>`, `<strong>`, `<em>`, `<code>`, `<pre>`, listas `<ul>`/`<ol>` con `<li>`, subtítulos `<h2>`–`<h4>`, tablas y enlaces `<a href="https://…">`. No uses `<script>`, `<style>`, `<img>` ni `<iframe>`: se eliminan al importar. Un texto sin etiquetas se importa como párrafos |
| `type`                      | `"PRACTICAL"` (práctico) o `"THEORETICAL"` (teórico)                                                                                                                                                                                                                                                                                                           |
| `difficulty`                | `BASIC`, `MEDIUM` o `ADVANCED`                                                                                                                                                                                                                                                                                                                                 |
| `retries`                   | Entero ≥ 0. 0 = un solo intento                                                                                                                                                                                                                                                                                                                                |
| `approvalThreshold`         | Entero entre 0 y 100                                                                                                                                                                                                                                                                                                                                           |
| `opensDate` / `opensTime`   | `"YYYY-MM-DD"` / `"HH:mm"`, o `null` (abre al publicar; hora por defecto 00:00)                                                                                                                                                                                                                                                                                |
| `dueDate` / `dueTime`       | `"YYYY-MM-DD"` / `"HH:mm"`, o `null` (sin fecha límite; hora por defecto 23:59). Debe ser posterior a la apertura                                                                                                                                                                                                                                              |
| `practical.language`        | Código del catálogo de lenguajes de la plataforma (`JAVA`, `JAVASCRIPT`, …)                                                                                                                                                                                                                                                                                    |
| `practical.practicalType`   | Modalidad. Hoy la pantalla solo admite `"ALGORITHMS_WITH_AUTOMATIC_TESTS"`                                                                                                                                                                                                                                                                                     |
| `practical`                 | Solo si `type` es `"PRACTICAL"`; para un teórico va `null`                                                                                                                                                                                                                                                                                                     |
| `settings.timeLimitMinutes` | `null` (sin límite) o entero de 1 a 10080                                                                                                                                                                                                                                                                                                                      |
| `settings.onTimeLimit`      | `SUBMIT`, `CLOSE` o `MARK_LATE` si hay límite de tiempo; `null` si no hay (el motor rechaza uno sin el otro)                                                                                                                                                                                                                                                   |
| `settings.gradingMode`      | `AUTOMATIC`, `MANUAL` o `MIXED`                                                                                                                                                                                                                                                                                                                                |
| `settings.itemsAllowed`     | `true` o `false`                                                                                                                                                                                                                                                                                                                                               |
| `settings.scoreRounding`    | `HALF_UP`, `DOWN` o `NONE`                                                                                                                                                                                                                                                                                                                                     |
| `settings.coins`            | Entero ≥ 0 (estándar: 50)                                                                                                                                                                                                                                                                                                                                      |
| `settings.xpPoints`         | `null` (la experiencia estándar de la dificultad) o puntos ≥ 0. 0 = no otorga experiencia                                                                                                                                                                                                                                                                      |

Si una fecha ya pasó al importar, la pantalla la reemplaza por la estándar (hoy + 7 días) y lo avisa.

## Plantilla

```json
{
  "format": "tpi.challenge-create/v1",
  "title": "Ordenamiento por inserción",
  "description": "<p>Implementá <strong>insertion sort</strong> y pasá las pruebas.</p>",
  "type": "PRACTICAL",
  "difficulty": "MEDIUM",
  "retries": 2,
  "approvalThreshold": 60,
  "opensDate": null,
  "opensTime": null,
  "dueDate": "2026-10-29",
  "dueTime": "23:59",
  "practical": {
    "language": "JAVA",
    "practicalType": "ALGORITHMS_WITH_AUTOMATIC_TESTS"
  },
  "settings": {
    "timeLimitMinutes": null,
    "onTimeLimit": null,
    "gradingMode": "AUTOMATIC",
    "itemsAllowed": true,
    "scoreRounding": "HALF_UP",
    "coins": 50,
    "xpPoints": null
  }
}
```
