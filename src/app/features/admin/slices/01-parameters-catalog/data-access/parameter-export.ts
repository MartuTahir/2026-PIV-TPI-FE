import { CsvColumn } from '../../../../../core/services/export.service';
import { GlobalParameter } from './global-parameter.model';

/** Row of the parameters export: what the admin reads, not the whole registry entry. */
export type ExportedParameter = Record<string, unknown> & {
  key: string;
  name: string;
  value: unknown;
  version: number;
};

/** Columns of the parameters CSV, with the headers the admin reads. */
export const PARAMETER_CSV_COLUMNS: CsvColumn<ExportedParameter>[] = [
  { key: 'key', header: 'Clave' },
  { key: 'name', header: 'Nombre' },
  { key: 'value', header: 'Valor' },
  // i18n-exempt: Spanish fallback; the dictionaries hold the translation
  { key: 'version', header: 'Versión' },
];

/**
 * Flattens the registry the Backoffice returns for the JSON and CSV downloads.
 *
 * @param parameters parameters as the backend sent them.
 * @returns one row per parameter; a parameter without a name exports an empty one.
 */
export function toExportRows(parameters: readonly GlobalParameter[]): ExportedParameter[] {
  return parameters.map(parameter => ({
    key: parameter.key,
    name: parameter.name ?? '',
    value: parameter.value,
    version: parameter.version,
  }));
}

/**
 * Name of the downloaded file, without extension.
 *
 * @param now moment of the download.
 */
export function parameterExportFilename(now: Date): string {
  return `parametros-globales-${now.toISOString().slice(0, 10)}`;
}
