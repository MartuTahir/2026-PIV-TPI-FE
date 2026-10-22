import { sha256Hex } from './sha256-hex';

describe('sha256Hex', () => {
  it('hashesTheEmptyString', async () => {
    expect(await sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('hashesAnAsciiString', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('hashesTheUtf8BytesOfAccentedText', async () => {
    expect(await sha256Hex('profile: java21\nname: "Evaluación – árbol ñandú"\n')).toBe(
      '8d830561b0343e233b56dfd72c09646672c7e4e8fe62c6f06c77d871651d8a8c',
    );
  });
});
