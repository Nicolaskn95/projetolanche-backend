import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  novoTokenRedefinicao,
  usarTokenRedefinicao,
} from '../../../../../src/modulos/autenticacao/dominio/token-redefinicao';
import {
  normalizarEmail,
  type UsuarioLojista,
  type UsuarioSuperAdmin,
} from '../../../../../src/modulos/autenticacao/dominio/usuario';

const UMA_HORA = 3_600_000;
const agora = new Date('2026-11-14T22:30:00.000Z');

const lojista: UsuarioLojista = {
  id: '0000000000000000000000aa',
  nome: 'Ana Silva',
  email: normalizarEmail('ana@exemplo.com'),
  senhaHash: 'hash',
  papel: 'lojista',
  tenantId: tenantIdDe('65a1b2c3d4e5f60718293a4b'),
};

const superAdmin: UsuarioSuperAdmin = {
  id: '0000000000000000000000bb',
  nome: 'Admin',
  email: normalizarEmail('admin@exemplo.com'),
  senhaHash: 'hash',
  papel: 'super_admin',
};

describe('novoTokenRedefinicao', () => {
  it('vale 1 hora a partir de agora, ainda não usado, com a loja do lojista', () => {
    expect(novoTokenRedefinicao(lojista, 'hash-do-token', agora)).toEqual({
      usuarioId: lojista.id,
      tenantId: lojista.tenantId,
      tokenHash: 'hash-do-token',
      expiraEm: new Date(agora.getTime() + UMA_HORA),
      usadoEm: null,
    });
  });

  it('do Super Admin, fica sem tenantId', () => {
    expect(
      novoTokenRedefinicao(superAdmin, 'hash-do-token', agora).tenantId,
    ).toBeNull();
  });
});

describe('usarTokenRedefinicao', () => {
  const token = novoTokenRedefinicao(lojista, 'hash-do-token', agora);

  it('dentro da validade, devolve o token marcado como usado agora', () => {
    const momento = new Date(agora.getTime() + UMA_HORA - 1);

    expect(usarTokenRedefinicao(token, momento)).toEqual({
      ...token,
      usadoEm: momento,
    });
  });

  it.each([
    ['inexistente', null, agora],
    ['no instante em que vence', token, new Date(agora.getTime() + UMA_HORA)],
    ['depois de 1 hora', token, new Date(agora.getTime() + UMA_HORA + 1)],
    ['já usado', { ...token, usadoEm: agora }, agora],
  ])(
    'recusa o token %s com TOKEN_REDEFINICAO_INVALIDO',
    (_caso, dado, momento) => {
      let erro: unknown;
      try {
        usarTokenRedefinicao(dado, momento);
      } catch (lancado) {
        erro = lancado;
      }
      expect(erro).toMatchObject({ codigo: 'TOKEN_REDEFINICAO_INVALIDO' });
    },
  );
});
