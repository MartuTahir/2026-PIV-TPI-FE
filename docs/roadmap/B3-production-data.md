# B3 — datos reales en los providers de Roadmap

`ROADMAP_DATA_PROVIDERS` registra adaptadores HTTP para progreso, inventario,
insignias y progreso por comisión. La lista compartida se usa desde Roadmap y Ranking;
por eso no debe incluir un banco ficticio disponible para cualquier consumidor.

Se retira la vinculación de `BankDataPort` con `InMemoryBankAdapter`. No se reemplaza
por un cliente nuevo ni se agrega una escritura de vidas/monedas en Roadmap.
No hay consumidores de BankDataPort en las pantallas actuales de la base inspeccionada.
Una futura pantalla que requiera ese contrato tendrá que integrar explícitamente su
fuente de verdad, en vez de recibir automáticamente el banco simulado.

Los saldos visuales se leen del progreso/inventario HTTP. El alumno del progreso sale
de AuthService.currentUser y el curso se abre con el contexto de la ruta/pantalla;
RoadmapStore ya vuelve a consultar al cambiar de sesión y no inventa un alumno si
no hay sesión. Las preferencias visuales locales no se convierten en saldos.

Los adaptadores in-memory y sus semillas se conservan como fixtures explícitas para
pruebas/demos: no se borran ni se reescriben los archivos modificados por la PR #1691.
Esa PR resuelve el contexto del inventario y los máximos de vidas de los mocks; B3
resuelve su exposición accidental a producción y no depende de mergearla primero.

Las regresiones de roadmap.providers.spec.ts comprueban la selección de adaptadores,
la ausencia del banco y la lectura HTTP aunque localStorage esté bloqueado o contenga
saldos ficticios. Ante un 503 no se usa ese saldo como fallback. Los tests existentes
de RoadmapStore cubren el cambio de alumno, el curso abierto y la ausencia de sesión.

No se borran datos del navegador del usuario. Las claves históricas del banco pueden
permanecer, pero los providers de producción no las leen ni escriben. La identidad,
la matrícula y los permisos siguen siendo verificados por los servicios reales.
