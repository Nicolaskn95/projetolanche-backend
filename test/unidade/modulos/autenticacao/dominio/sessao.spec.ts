import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  conteudoTokenAcesso,
  montarSessao,
  novaSessao,
  prazoSessao,
  sessaoVigente,
  type Titular,
} from '../../../../../src/modulos/autenticacao/dominio/sessao';
import { normalizarEmail } from '../../../../../src/modulos/autenticacao/dominio/usuario';

const TENANT = tenantIdDe('65a1b2c3d4e5f60718293a4b');

const lojista: Titular = {
  usuario: {
    id: '0000000000000000000000aa',
    nome: 'Ana',
    email: normalizarEmail('ana@exemplo.com'),
    senhaHash: 'hash-secreto',
    papel: 'lojista',
    tenantId: TENANT,
  },
  loja: { id: TENANT, nome: 'Lanche da Ana', slug: 'lanche-da-ana' },
};

const superAdmin: Titular = {
  usuario: {
    id: '0000000000000000000000bb',
    nome: 'Root',
    email: normalizarEmail('root@exemplo.com'),
    senhaHash: 'hash-secreto',
    papel: 'super_admin',
  },
  loja: null,
};

const tokenAcesso = { token: 'jwt.assinado', validadeSegundos: 900 };

describe('novaSessao', () => {
  const agora = new Date('2026-11-14T22:30:00.000Z');

  it('guarda o hash do token de renovação e expira em SESSAO_VALIDADE_DIAS dias', () => {
    expect(novaSessao(lojista, 'hash-do-token', agora, 30)).toEqual({
      usuarioId: '0000000000000000000000aa',
      tenantId: TENANT,
      tokenHash: 'hash-do-token',
      ultimoUsoEm: agora,
      expiraEm: new Date('2026-12-14T22:30:00.000Z'),
    });
  });

  it('não tem tenantId quando o usuário é Super Admin', () => {
    expect(novaSessao(superAdmin, 'h', agora, 1)).toMatchObject({
      tenantId: null,
      expiraEm: new Date('2026-11-15T22:30:00.000Z'),
    });
  });
});

const SID = '0000000000000000000000cc';

describe('conteudoTokenAcesso', () => {
  it('leva o tenantId do lojista e o sid da sessão', () => {
    expect(conteudoTokenAcesso(lojista, SID)).toEqual({
      sub: '0000000000000000000000aa',
      papel: 'lojista',
      tenantId: TENANT,
      sid: SID,
    });
  });

  it('não leva tenantId para o Super Admin', () => {
    expect(conteudoTokenAcesso(superAdmin, SID)).toEqual({
      sub: '0000000000000000000000bb',
      papel: 'super_admin',
      sid: SID,
    });
  });
});

describe('montarSessao', () => {
  it('devolve a sessão do lojista com a loja, sem a senha', () => {
    expect(montarSessao(lojista, tokenAcesso)).toEqual({
      tokenAcesso: 'jwt.assinado',
      validadeSegundos: 900,
      papel: 'lojista',
      usuario: {
        id: '0000000000000000000000aa',
        nome: 'Ana',
        email: 'ana@exemplo.com',
      },
      loja: { id: TENANT, nome: 'Lanche da Ana', slug: 'lanche-da-ana' },
    });
  });

  it('devolve a sessão do Super Admin sem loja', () => {
    expect(montarSessao(superAdmin, tokenAcesso)).toEqual({
      tokenAcesso: 'jwt.assinado',
      validadeSegundos: 900,
      papel: 'super_admin',
      usuario: {
        id: '0000000000000000000000bb',
        nome: 'Root',
        email: 'root@exemplo.com',
      },
    });
  });
});

describe('prazoSessao', () => {
  it('marca o uso agora e empurra expiraEm para mais SESSAO_VALIDADE_DIAS dias (validade deslizante)', () => {
    expect(prazoSessao(new Date('2026-11-14T22:30:00.000Z'), 30)).toEqual({
      ultimoUsoEm: new Date('2026-11-14T22:30:00.000Z'),
      expiraEm: new Date('2026-12-14T22:30:00.000Z'),
    });
  });
});

describe('sessaoVigente', () => {
  const expiraEm = new Date('2026-12-14T22:30:00.000Z');

  it('vale até um instante antes de expiraEm', () => {
    expect(
      sessaoVigente({ expiraEm }, new Date('2026-12-14T22:29:59.999Z')),
    ).toBe(true);
  });

  it('não vale mais no próprio instante de expiraEm nem depois', () => {
    expect(sessaoVigente({ expiraEm }, expiraEm)).toBe(false);
    expect(
      sessaoVigente({ expiraEm }, new Date('2026-12-15T00:00:00.000Z')),
    ).toBe(false);
  });
});
