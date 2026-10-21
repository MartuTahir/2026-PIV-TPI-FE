/**
 * Mock of the endpoints behind the auto-grading authoring page (HU-9.2-T8), for local development ONLY.
 *
 * The teacher opens `/challenges/practical/edit/demo-auto-grading`, goes to the execution tab and
 * sees the form with its dry-run section. For that the page reads:
 * - `GET /api/practical-challenge/challenges/:id` the challenge (any id answers the same demo, with that id);
 * - `GET .../challenges/:id/template/files` the template: a `tests/grading.yml` that the form parses
 *   into two cards, two Java test classes under `tests/src/test/java/` and one source file;
 * - `GET .../challenges/:id/content/status` the readiness, always complete;
 * - `GET /api/sandbox/grading/profiles` one Java profile with the two card types the editor knows;
 * - `GET /api/notifications/chat/{unread,channels}` empty answers, so the navbar does not fail.
 *
 * Answers are written raw in snake_case, like the real services: the profiles call skips the
 * front's case conversion, and `server.mjs` renames the keys of `res.json`, which would break it.
 * The dry-run itself is `sandbox-dry-run-api.mjs`. Nothing here is persisted.
 */

const CHALLENGE_BASE = '/api/practical-challenge/challenges/:id';
const REPOSITORY_URL = 'https://github.com/preview-org/demo-auto-grading';
const VERSION_COMMIT_SHA = 'b'.repeat(40);

/** Profile served by the mock; the template `grading.yml` refers to it. */
const PROFILE_ID = 'java21-junit';

const GRADING_YML = `schemaVersion: 1
profile: ${PROFILE_ID}
limits:
  timeoutSec: 30
  memoryMb: 512
suites:
  - id: pila-basica
    name: "Pila básica"
    points: 40
    scoring: proportional
    select:
      classes:
        - com.acme.pila.PilaBasicaTest

  - id: pila-bordes
    name: "Casos borde de la pila"
    points: 60
    scoring: all_or_nothing
    visibility: score
    select:
      classes:
        - com.acme.pila.PilaBordesTest
      methods:
        - pilaVaciaLanzaExcepcion
        - desapilarDevuelveElUltimo
`;

const PILA_BASICA_TEST = `package com.acme.pila;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class PilaBasicaTest {
  @Test
  void apilarAumentaElTamanio() {
    Pila<Integer> pila = new Pila<>();
    pila.apilar(1);
    assertEquals(1, pila.tamanio());
  }

  @Test
  void cimaDevuelveElUltimoApilado() {
    Pila<String> pila = new Pila<>();
    pila.apilar("a");
    pila.apilar("b");
    assertEquals("b", pila.cima());
  }
}
`;

const PILA_BORDES_TEST = `package com.acme.pila;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class PilaBordesTest {
  @Test
  void pilaVaciaLanzaExcepcion() {
    assertThrows(IllegalStateException.class, () -> new Pila<Integer>().desapilar());
  }

  @Test
  void desapilarDevuelveElUltimo() {
    Pila<Integer> pila = new Pila<>();
    pila.apilar(7);
    assertEquals(7, pila.desapilar());
  }

  @Test
  void tamanioVuelveACeroAlVaciar() {
    Pila<Integer> pila = new Pila<>();
    pila.apilar(1);
    pila.desapilar();
    assertEquals(0, pila.tamanio());
  }
}
`;

const PILA_SOURCE = `package com.acme.pila;

import java.util.ArrayDeque;
import java.util.Deque;

public class Pila<T> {
  private final Deque<T> elementos = new ArrayDeque<>();

  public void apilar(T elemento) {
    elementos.push(elemento);
  }

  public T desapilar() {
    if (elementos.isEmpty()) throw new IllegalStateException("La pila está vacía");
    return elementos.pop();
  }

  public T cima() {
    return elementos.peek();
  }

  public int tamanio() {
    return elementos.size();
  }
}
`;

const TEMPLATE_FILES = [
  { path: 'tests/grading.yml', content: GRADING_YML },
  { path: 'tests/src/test/java/com/acme/pila/PilaBasicaTest.java', content: PILA_BASICA_TEST },
  { path: 'tests/src/test/java/com/acme/pila/PilaBordesTest.java', content: PILA_BORDES_TEST },
  { path: 'src/main/java/com/acme/pila/Pila.java', content: PILA_SOURCE },
];

const PROFILES = {
  profiles: [
    {
      id: PROFILE_ID,
      display_name: 'Java 21 + JUnit 5',
      image: 'ghcr.io/example/tpi-preview-java21-junit@sha256:' + 'c'.repeat(64),
      desktop_toolchain_image: null,
      card_types: [
        {
          id: 'class',
          label: 'Clase de test',
          selectors: [
            { field: 'classes', label: 'Clase', format: 'java-binary-name', min: 1, max: 1 },
          ],
        },
        {
          id: 'methods',
          label: 'Métodos de una clase',
          selectors: [
            { field: 'classes', label: 'Clase', format: 'java-binary-name', min: 1, max: 1 },
            { field: 'methods', label: 'Métodos', format: 'java-identifier', min: 1, max: 50 },
          ],
        },
      ],
      limits: {
        default_timeout_sec: 30,
        max_timeout_sec: 120,
        timeout_options_sec: [10, 20, 30, 60, 120],
        default_memory_mb: 512,
        max_memory_mb: 2048,
        memory_options_mb: [256, 512, 1024, 2048],
      },
    },
  ],
};

/** Sends `body` untouched: no key renaming, whatever `res.json` has been wrapped with. */
function sendWire(res, body) {
  res.type('application/json').send(JSON.stringify(body));
}

/**
 * Registers the auto-grading preview routes.
 * @param app express app
 * @param options.requireSession answers 401 and returns null when there is no session
 */
export function registerAutoGradingPreviewMock(app, { requireSession }) {
  // Calls the same session guard on every route, like the other mocks.
  const get = (path, body) =>
    app.get(path, (req, res) => {
      if (!requireSession(req, res)) return;
      sendWire(res, typeof body === 'function' ? body(req) : body);
    });

  get(CHALLENGE_BASE, req => ({
    id: req.params.id,
    title: 'Pila genérica · Demo de autocorrección',
    statement:
      'Implementá una pila genérica en Java (apilar, desapilar, cima, tamaño) y verificá los casos básicos y los bordes.',
    difficulty: 'BASIC',
    type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
    language: 'JAVA',
    repository_url: REPOSITORY_URL,
    version_commit_sha: VERSION_COMMIT_SHA,
  }));
  get(`${CHALLENGE_BASE}/template/files`, TEMPLATE_FILES);
  get(`${CHALLENGE_BASE}/content/status`, { complete: true, missing: [] });
  get('/api/sandbox/grading/profiles', PROFILES);
  get('/api/notifications/chat/unread', { total: 0, channels: [] });
  get('/api/notifications/chat/channels', []);
  get('/api/notifications/chat/conversations', []);
  get('/api/notifications/unread-count', { count: 0 });
}
