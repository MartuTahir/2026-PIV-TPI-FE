import { Injectable } from '@angular/core';

export interface CsvColumn<T> {
  key: keyof T;
  header: string;
}

/**
 * Servicio de utilidad del lado del cliente para exportar datos en formato JSON y CSV (Slice 7).
 * No requiere endpoints de backend dedicados para la exportación.
 */
@Injectable({
  providedIn: 'root',
})
export class ExportService {
  /**
   * Exporta cualquier estructura de datos a un archivo .json y dispara la descarga en el navegador.
   *
   * @param data Datos a exportar
   * @param filename Nombre del archivo (sin extensión)
   */
  exportToJson(data: unknown, filename: string): void {
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
    this.triggerDownload(blob, `${filename}.json`);
  }

  /**
   * Convierte un array de objetos a formato CSV y dispara la descarga en el navegador.
   *
   * @param data Lista de objetos a exportar
   * @param filename Nombre del archivo (sin extensión)
   * @param columns Mapeo opcional de claves a encabezados legibles
   */
  exportToCsv<T extends Record<string, unknown>>(
    data: T[],
    filename: string,
    columns?: CsvColumn<T>[],
  ): void {
    const csvContent = this.convertToCsv(data, columns);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    this.triggerDownload(blob, `${filename}.csv`);
  }

  /**
   * Convierte un array de objetos a una cadena CSV escapando comas, saltos de línea y comillas.
   */
  convertToCsv<T extends Record<string, unknown>>(data: T[], columns?: CsvColumn<T>[]): string {
    if (!data || data.length === 0) {
      if (columns && columns.length > 0) {
        return columns.map(c => this.escapeCsvValue(c.header)).join(',');
      }
      return '';
    }

    const resolvedColumns: CsvColumn<T>[] =
      columns && columns.length > 0
        ? columns
        : (Object.keys(data[0]) as (keyof T)[]).map(key => ({
            key,
            header: String(key),
          }));

    const headerRow = resolvedColumns.map(col => this.escapeCsvValue(col.header)).join(',');

    const rows = data.map(item =>
      resolvedColumns
        .map(col => {
          const val = item[col.key];
          return this.escapeCsvValue(val);
        })
        .join(','),
    );

    return [headerRow, ...rows].join('\r\n');
  }

  /**
   * Escapa valores para que sean válidos en formato CSV (RFC 4180).
   */
  private escapeCsvValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '""';
    }

    let stringVal: string;
    if (typeof value === 'string') {
      stringVal = value;
    } else if (
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      typeof value === 'bigint'
    ) {
      stringVal = value.toString();
    } else if (typeof value === 'object') {
      stringVal = JSON.stringify(value);
    } else {
      stringVal = JSON.stringify(value) ?? '';
    }

    // Escapar comillas dobles duplicándolas
    const escaped = stringVal.replace(/"/g, '""');
    return `"${escaped}"`;
  }

  /**
   * Crea un elemento <a> transitorio y simula un clic para descargar el Blob.
   */
  private triggerDownload(blob: Blob, fullFilename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fullFilename;
    anchor.style.display = 'none';

    document.body.appendChild(anchor);
    anchor.click();

    setTimeout(() => {
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    }, 100);
  }
}
