import { Alert } from './alerts.models';
import { formatAlertDescription } from './alerts-formatter';

describe('alerts-formatter', () => {
  const baseAlert: Alert = {
    id: 'al-test',
    thresholdId: 'th-test',
    indicator: 'FAILURE_RATE',
    courseId: 'CURS-101',
    currentValue: 45,
    status: 'ACTIVE',
    triggeredAt: '2026-10-13T10:00:00Z',
    resolvedAt: null,
    details: null,
  };

  it('returns fallback when details is null or empty', () => {
    expect(formatAlertDescription({ ...baseAlert, details: null })).toBe(
      'Sin detalles adicionales registrados.',
    );
    expect(formatAlertDescription({ ...baseAlert, details: '   ' })).toBe(
      'Sin detalles adicionales registrados.',
    );
  });

  it('formats upper threshold breach with unit', () => {
    const alert: Alert = {
      ...baseAlert,
      currentValue: 55,
      details:
        'Indicator FAILURE_RATE breached threshold: current value=55 (boundaries: min=null, max=50)',
    };
    expect(formatAlertDescription(alert)).toBe(
      'El valor registrado (55 %) superó el límite máximo tolerado de 50 %.',
    );
  });

  it('formats lower threshold breach with unit', () => {
    const alert: Alert = {
      ...baseAlert,
      indicator: 'CSAT_SATISFACTION',
      currentValue: 60,
      details:
        'Indicator CSAT_SATISFACTION breached threshold: current value=60 (boundaries: min=70, max=null)',
    };
    expect(formatAlertDescription(alert)).toBe(
      'El valor registrado (60 %) cayó por debajo del límite mínimo tolerado de 70 %.',
    );
  });

  it('formats bounded range breach with both min and max', () => {
    const alert: Alert = {
      ...baseAlert,
      indicator: 'INACTIVITY_DAYS',
      currentValue: 25,
      details:
        'Indicator INACTIVITY_DAYS breached threshold: current value=25 (boundaries: min=5, max=20)',
    };
    expect(formatAlertDescription(alert)).toBe(
      'El valor registrado (25 días) transgredió el rango aceptable (5 días — 20 días).',
    );
  });

  it('formats restored values message', () => {
    const alert: Alert = {
      ...baseAlert,
      currentValue: 20,
      status: 'RESOLVED',
      details:
        'Indicator FAILURE_RATE value 20 restored to acceptable boundaries (min: 0, max: 30)',
    };
    expect(formatAlertDescription(alert)).toBe(
      'El valor registrado (20 %) se restableció dentro del rango aceptable (0 % — 30 %).',
    );
  });

  it('formats manual resolution standalone', () => {
    const alert: Alert = {
      ...baseAlert,
      status: 'RESOLVED',
      details: 'Alert resolved manually by administrator',
    };
    expect(formatAlertDescription(alert)).toBe('Alerta resuelta manualmente por el administrador.');
  });

  it('formats breach combined with manual resolution suffix', () => {
    const alert: Alert = {
      ...baseAlert,
      currentValue: 55,
      status: 'RESOLVED',
      details:
        'Indicator FAILURE_RATE breached threshold: current value=55 (boundaries: min=null, max=50) | Alert resolved manually by administrator',
    };
    expect(formatAlertDescription(alert)).toBe(
      'El valor registrado (55 %) superó el límite máximo tolerado de 50 %. (Resuelta manualmente por el administrador)',
    );
  });

  it('preserves existing custom Spanish text', () => {
    const alert: Alert = {
      ...baseAlert,
      details: 'La tasa de reprobación superó el límite fijado.',
    };
    expect(formatAlertDescription(alert)).toBe('La tasa de reprobación superó el límite fijado.');
  });
});
