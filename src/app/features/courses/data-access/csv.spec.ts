import { CSV_SEPARATOR, csvDocument, csvField } from './csv';

describe('csv', () => {
  it('splits the fields on a semicolon, which spreadsheets in es-AR expect', () => {
    expect(CSV_SEPARATOR).toBe(';');
  });

  it('leaves a plain field as it is', () => {
    expect(csvField('Román Riquelme')).toBe('Román Riquelme');
    expect(csvField('')).toBe('');
  });

  it('quotes a field that holds the separator, a quote or a line break', () => {
    expect(csvField('Pérez; Juan')).toBe('"Pérez; Juan"');
    expect(csvField('El "Pato"')).toBe('"El ""Pato"""');
    expect(csvField('línea 1\nlínea 2')).toBe('"línea 1\nlínea 2"');
    expect(csvField('fin\r')).toBe('"fin\r"');
  });

  it('keeps a field that starts like a formula as text', () => {
    expect(csvField('=HYPERLINK("http://x","clic")')).toBe('"\'=HYPERLINK(""http://x"",""clic"")"');
    expect(csvField('+54 11 5555')).toBe("'+54 11 5555");
    expect(csvField('-2+3')).toBe("'-2+3");
    expect(csvField('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvField('Ana = Bea')).toBe('Ana = Bea');
  });

  it('builds the file with a BOM, one line per row and CRLF line ends', () => {
    const file = csvDocument([
      ['Nombre', 'Email'],
      ['Ana', 'ana@utn.edu.ar'],
    ]);

    expect(file.startsWith('﻿')).toBe(true);
    expect(file.slice(1)).toBe('Nombre;Email\r\nAna;ana@utn.edu.ar\r\n');
  });

  it('quotes the fields of every row, header included', () => {
    expect(csvDocument([['a;b'], ['c"d']]).slice(1)).toBe('"a;b"\r\n"c""d"\r\n');
  });
});
