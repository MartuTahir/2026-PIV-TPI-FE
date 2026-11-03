# Personaje 3D y Diálogos de Profesores en el Mundo Hexagonal (Hex World)

## 1. Visión General

Esta funcionalidad permite renderizar a los profesores asignados a un curso como NPCs dinámicos y autónomos que recorren el mapa 3D hexagonal. Los estudiantes pueden acercarse a interactuar con ellos mediante la tecla `E` o haciendo clic en el banner interactivo para entablar un diálogo con frases motivacionales o consejos del profesor.

## 2. Componentes Clave

### 2.1 Servicio de Datos (`ProfessorCharacterService`)

- Ubicación: `src/app/features/roadmap/data-access/professor-character/professor-character.service.ts`
- Consume los endpoints:
  - `GET /api/roadmap/professors/me/character`: Obtiene la configuración del avatar y los diálogos del profesor autenticado.
  - `PUT /api/roadmap/professors/me/character`: Guarda o actualiza el personaje del profesor.
  - `GET /api/roadmap/courses/{courseId}/professors/characters`: Lista los personajes de todos los profesores asignados a la cohorte del curso.
- **Resiliencia & Fallback**: Si el backend aún no cuenta con el endpoint o la migración desplegada (por ejemplo, en entornos de desarrollo previo al merge), se utiliza un fallback local con un avatar predeterminado de hechicero (Mage) y diálogos cordiales que no confunden al estudiante con su propio usuario.

### 2.2 Controlador de Movimiento Autónomo (`ProfessorNpcController`)

- Ubicación: `src/app/features/roadmap/engine/professor-npc-controller.ts`
- **Spawn Seguro**: Aparecen en hexágonos transitables alejados del punto de spawn inicial del jugador (distancia mínima de 8 unidades).
- **Evitación de Obstáculos**: Comprueba los colisionadores del escenario (árboles, rocas, castillos, decoraciones) evitando posicionarse sobre estructuras o atravesarlas. Si queda trabado por más de 1.2 segundos, recalcula automáticamente una nueva ruta.
- **Movimiento Fluido**: Deambula libremente priorizando hexágonos continuos y evitando retrocesos inmediatos.
- **Interacción y Saludo**:
  - Saluda al estudiante agitando la mano (`wave`) cuando entra en el radio de detección (`NPC_GREET_RADIUS`).
  - Durante el diálogo (`talk`), se detiene y mira hacia el estudiante.
  - Al cerrar el diálogo, retoma su patrulla habitual tras un cooldown de cortesía.
  - Actualiza periódicamente el loop de la mascota o compañero que acompaña al profesor (dron, búho, etc.).

### 2.3 Integración en Hex World (`HexWorldPageComponent`)

- Ubicación: `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.ts`
- Método `spawnProfessors()`: Carga los modelos GLB con `AvatarModularBuilder`, instancia los controladores `ProfessorNpcController`, registra los colliders y monta el diálogo modal interactivo accesible vía teclado (`E`) o mouse.
