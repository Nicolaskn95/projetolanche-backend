import { tenantIdDe } from '../../../../src/compartilhado/tenant/tenant-id';

describe('tenantIdDe', () => {
  it('aceita o ObjectId em texto de 24 caracteres hexadecimais minúsculos', () => {
    expect(tenantIdDe('65a1b2c3d4e5f60718293a4b')).toBe(
      '65a1b2c3d4e5f60718293a4b',
    );
  });

  it.each(['', '65A1B2C3D4E5F60718293A4B', '65a1b2c3d4e5f60718293a4', 'x'])(
    'recusa %p',
    (texto) => {
      expect(() => tenantIdDe(texto)).toThrow(`tenantId inválido: "${texto}"`);
    },
  );
});
