import { GlobalParameter } from './global-parameter.model';
import { PARAMETER_CSV_COLUMNS, parameterExportFilename, toExportRows } from './parameter-export';

describe('toExportRows', () => {
  it('keeps the key, name, value and version of every parameter', () => {
    const parameters: GlobalParameter[] = [
      { key: 'PAR-01', name: 'Intentos diarios', value: 10, version: 1, status: 'CONFIRMED' },
    ];

    expect(toExportRows(parameters)).toEqual([
      { key: 'PAR-01', name: 'Intentos diarios', value: 10, version: 1 },
    ]);
  });

  it('exports an empty name for a parameter the backend sent without one', () => {
    const rows = toExportRows([{ key: 'PAR-19', value: 5, version: 2, status: 'CANDIDATE' }]);

    expect(rows[0].name).toBe('');
  });

  it('does not leak descriptive metadata into the file', () => {
    const rows = toExportRows([
      {
        key: 'PAR-01',
        value: 1,
        version: 1,
        status: 'CONFIRMED',
        description: 'x',
        consumers: ['T03'],
      },
    ]);

    expect(Object.keys(rows[0]).sort()).toEqual(['key', 'name', 'value', 'version']);
  });

  it('returns no rows when there are no parameters', () => {
    expect(toExportRows([])).toEqual([]);
  });
});

describe('parameterExportFilename', () => {
  it('names the file after the day of the download', () => {
    expect(parameterExportFilename(new Date('2026-10-09T23:59:00Z'))).toBe(
      'parametros-globales-2026-10-09',
    );
  });
});

describe('PARAMETER_CSV_COLUMNS', () => {
  it('uses the headers the admin reads', () => {
    expect(PARAMETER_CSV_COLUMNS.map(column => column.header)).toEqual([
      'Clave',
      'Nombre',
      'Valor',
      'Versión',
    ]);
  });
});
