import {
  normalizarEmail,
  reconstituirUsuario,
} from '../../../../../src/modulos/autenticacao/dominio/usuario';

const TENANT = '65a1b2c3d4e5f60718293a4b';

describe('normalizarEmail', () => {
  it('compara e grava o e-mail sempre em minúsculas', () => {
    expect(normalizarEmail('Ana.Silva@Exemplo.COM')).toBe(
      'ana.silva@exemplo.com',
    );
  });
});

describe('reconstituirUsuario', () => {
  const registro = {
    id: '0000000000000000000000aa',
    nome: 'Ana',
    email: 'ana@exemplo.com',
    senhaHash: '$argon2id$...',
  };

  it('reconstitui o lojista com o tenantId da loja', () => {
    expect(
      reconstituirUsuario({ ...registro, papel: 'lojista', tenantId: TENANT }),
    ).toEqual({ ...registro, papel: 'lojista', tenantId: TENANT });
  });

  it('reconstitui o Super Admin sem tenantId', () => {
    expect(
      reconstituirUsuario({
        ...registro,
        papel: 'super_admin',
        tenantId: null,
      }),
    ).toEqual({ ...registro, papel: 'super_admin' });
  });

  it.each([null, undefined])(
    'recusa lojista sem tenantId (%p): estado ilegal',
    (tenantId) => {
      expect(() =>
        reconstituirUsuario({ ...registro, papel: 'lojista', tenantId }),
      ).toThrow('tenantId inválido');
    },
  );
});
