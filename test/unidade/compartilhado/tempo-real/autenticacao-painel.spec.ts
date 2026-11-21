import type {
  TokenAcessoVerificado,
  VerificadorTokenAcesso,
} from '../../../../src/compartilhado/autenticacao/verificador-token-acesso.porta';
import { ErroAplicacao } from '../../../../src/compartilhado/erros/erro-aplicacao';
import { autenticarPainel } from '../../../../src/compartilhado/tempo-real/autenticacao-painel';

const EXPIRA_EM = new Date('2026-11-20T22:15:00.000Z');
const SUB = '0000000000000000000000aa';

/** Aceita só os tokens cadastrados pelo teste. */
class VerificadorFalso implements VerificadorTokenAcesso {
  readonly tokens = new Map<string, TokenAcessoVerificado>();

  verificar(token: string): TokenAcessoVerificado | null {
    return this.tokens.get(token) ?? null;
  }
}

function erroDe(acao: () => unknown): ErroAplicacao {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroAplicacao) return erro;
  }
  throw new Error('Era esperado um ErroAplicacao.');
}

describe('autenticarPainel (canal /painel, RNF08)', () => {
  const verificador = new VerificadorFalso();
  verificador.tokens.set('lojista', {
    conteudo: {
      sub: SUB,
      papel: 'lojista',
      tenantId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
    },
    expiraEm: EXPIRA_EM,
  });
  verificador.tokens.set('admin', {
    conteudo: { sub: SUB, papel: 'super_admin' },
    expiraEm: EXPIRA_EM,
  });
  const autenticar = autenticarPainel(verificador);

  it('põe o lojista na sala da loja do token, até o exp dele', () => {
    expect(autenticar({ tokenAcesso: 'lojista' })).toEqual({
      sala: 'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
      expiraEm: EXPIRA_EM,
    });
  });

  it('token inválido ou expirado: NAO_AUTENTICADO', () => {
    const erro = erroDe(() => autenticar({ tokenAcesso: 'outro' }));
    expect(erro.codigo).toBe('NAO_AUTENTICADO');
  });

  it('token do Super Admin: ACESSO_NEGADO', () => {
    const erro = erroDe(() => autenticar({ tokenAcesso: 'admin' }));
    expect(erro.codigo).toBe('ACESSO_NEGADO');
  });
});
