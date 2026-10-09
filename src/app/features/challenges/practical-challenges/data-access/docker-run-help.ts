import { APP_CONTAINER_NAME } from './run-command';

/** One error the console may print after pasting the command, and what to do about it. */
export interface DockerRunTrouble {
  /** What the student sees in the console. */
  readonly symptom: string;
  /** What to do, in plain Spanish. */
  readonly remedy: string;
}

/**
 * The errors of `docs/run-command-contract.md` (desktop repository), explained for the student.
 * The page cannot see the console, so it lists them next to the command.
 */
export const DOCKER_RUN_TROUBLES: readonly DockerRunTrouble[] = [
  {
    symptom: '\'docker\' no se reconoce como un comando ("is not recognized")',
    remedy:
      'Docker Desktop no está instalado o la terminal se abrió antes de instalarlo. Instalalo (con el backend WSL 2), abrilo una vez, abrí una terminal nueva y pegá el comando otra vez.',
  },
  {
    symptom: '"error during connect" o "Cannot connect to the Docker daemon"',
    remedy:
      'Docker Desktop no está corriendo. Abrilo, esperá a que diga que está listo y pegá el comando otra vez.',
  },
  {
    symptom: `"Conflict. The container name "/${APP_CONTAINER_NAME}" is already in use"`,
    remedy: `La app ya está abierta en esta computadora: usá su ventana o cerrala. Si no ves ninguna ventana, ejecutá "docker stop ${APP_CONTAINER_NAME}", esperá a que termine y pegá el comando otra vez.`,
  },
  {
    symptom: '"TPI Assessment cannot start: no display."',
    remedy:
      'La app no llega a la pantalla de Windows (WSLg). En PowerShell ejecutá "wsl --update" y después "wsl --shutdown", reiniciá Docker Desktop y pegá el comando otra vez. Si sigue igual, actualizá el driver de tu placa de video: algunos drivers viejos hacen fallar la pantalla de WSL.',
  },
  {
    symptom:
      '"TPI Assessment cannot start: no browser sandbox." o "could not switch to its unprivileged user."',
    remedy:
      'El comando quedó incompleto. Copialo otra vez con el botón Copiar y pegalo sin cambios.',
  },
  {
    symptom: '"unexpected arguments after the image name."',
    remedy: 'Se agregó algo después del comando. Copialo otra vez y ejecutalo sin cambios.',
  },
  {
    symptom: '"manifest unknown", "pull access denied" o "denied"',
    remedy:
      'La imagen no se pudo descargar. Recargá esta página; si sigue pasando, avisale a tu docente.',
  },
  {
    symptom: 'La app dice que el código no es válido',
    remedy:
      'El código vence a los 5 minutos y sirve una sola vez. Pedí otro código acá y escribilo en el campo de la app: no hace falta volver a ejecutar el comando.',
  },
];

/** Commands that tell whether Docker and WSL are ready (PowerShell or cmd). */
export const DOCKER_DIAGNOSTICS: readonly string[] = [
  'docker version',
  'wsl --version',
  'wsl --update',
  'wsl --shutdown',
];
