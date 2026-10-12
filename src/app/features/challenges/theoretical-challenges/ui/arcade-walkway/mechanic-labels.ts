import { StudentQuestion } from '../../data-access/student-attempt.models';

import { stationOf } from './walkway-stations';

/** The names of the mechanics a question can get in the arcade scene, plus the dialog. */
export type MechanicKey =
  | 'DOORS'
  | 'BRIDGE'
  | 'SCROLLS'
  | 'DELIVERY'
  | 'TYPEWRITER'
  | 'CALCULATOR'
  | 'LECTERN'
  | 'CLOZE'
  | 'DIALOG';

/** What the professor reads for each mechanic, in castellano. */
export const MECHANIC_LABELS: Readonly<Record<MechanicKey, string>> = {
  DOORS: 'Puertas',
  BRIDGE: 'Puente',
  SCROLLS: 'Pergaminos',
  DELIVERY: 'Reparto',
  TYPEWRITER: 'Máquina de escribir',
  CALCULATOR: 'Calculadora',
  LECTERN: 'Atril',
  CLOZE: 'Huecos',
  DIALOG: 'Diálogo',
};

/** A tooltip for each mechanic: what the student does on the walkway to answer. */
export const MECHANIC_HINTS: Readonly<Record<MechanicKey, string>> = {
  DOORS: 'Puertas: el alumno responde pasando por la puerta de la opción elegida.',
  BRIDGE: 'Puente: el alumno completa los huecos del puente con las tablas del suelo.',
  SCROLLS: 'Pergaminos: el alumno junta los pergaminos en el orden correcto.',
  DELIVERY: 'Reparto: el alumno lleva cada objeto a su pedestal.',
  TYPEWRITER: 'Máquina de escribir: el alumno escribe la respuesta en la máquina.',
  CALCULATOR: 'Calculadora: el alumno ingresa el resultado en la calculadora.',
  LECTERN: 'Atril: el alumno escribe la respuesta en el pergamino del atril.',
  CLOZE:
    'Huecos: el alumno completa cada hueco del texto con su puerta, su máquina de escribir o su calculadora.',
  DIALOG:
    'Diálogo: no entra en ninguna mecánica de la escena; se responde hablando con el personaje.',
};

/**
 * The mechanic a question gets in the arcade scene: the one its station
 * takes, or the dialog when no mechanic fits it.
 * @param question the question, with the payload it has
 * @returns the mechanic key
 */
export const mechanicOf = (question: StudentQuestion): MechanicKey =>
  stationOf(question)?.mechanic ?? 'DIALOG';
