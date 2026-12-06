import type {
  TokenAcessoVerificado,
  VerificadorTokenAcesso,
} from '../../../../src/compartilhado/autenticacao/verificador-token-acesso.porta';
import { ErroAplicacao } from '../../../../src/compartilhado/erros/erro-aplicacao';
import { autenticarPainel } from '../../../../src/compartilhado/tempo-real/autenticacao-painel';
import { SessoesAtivasMemoria } from '../../../apoio/sessoes-ativas.memoria';

const EXPIRA_EM = new Date('2026-11-20T22:15:00.000Z');
const SUB = '0000000000000000000000aa';
const SID = '0000000000000000000000c1';

/** Aceita só os tokens cadastrados pelo teste. */
class VerificadorFalso implements VerificadorTokenAcesso {
  readonly tokens = new Map<string, TokenAcessoVerificado>();

  verificar(token: string): TokenAcessoVerificado | null {
    return this.tokens.get(token) ?? null;
  }
}

async function erroDe(acao: () => Promise<unknown>): Promise<ErroAplicacao> {
  try {
    await acao();
  } catch (erro) {
    if (erro instanceof ErroAplicacao) return erro;
  }
  throw new Error('Era esperado um ErroAplicacao.');
}

describe('autenticarPainel (canal /painel, RNF08)', () => {
  const verificador = new VerificadorFalso();
  const sessoes = new SessoesAtivasMemoria();
  sessoes.ativar(SID, SUB);
  verificador.tokens.set('lojista', {
    conteudo: {
      sub: SUB,
      papel: 'lojista',
      tenantId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      sid: SID,
    },
    expiraEm: EXPIRA_EM,
  });
  verificador.tokens.set('sem-sid', {
    conteudo: {
      sub: SUB,
      papel: 'lojista',
      tenantId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
    },
    expiraEm: EXPIRA_EM,
  });
  verificador.tokens.set('sessao-encerrada', {
    conteudo: {
      sub: SUB,
      papel: 'lojista',
      tenantId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      sid: '0000000000000000000000ff',
    },
    expiraEm: EXPIRA_EM,
  });
  verificador.tokens.set('admin', {
    conteudo: { sub: SUB, papel: 'super_admin', sid: SID },
    expiraEm: EXPIRA_EM,
  });
  const autenticar = autenticarPainel(verificador, sessoes);

  it('põe o lojista na sala da loja e na da sessão do token, até o exp dele', async () => {
    expect(await autenticar({ tokenAcesso: 'lojista' })).toEqual({
      salas: ['loja:aaaaaaaaaaaaaaaaaaaaaaaa', `sessao:${SID}`],
      expiraEm: EXPIRA_EM,
    });
  });

  it('token inválido ou expirado: NAO_AUTENTICADO', async () => {
    const erro = await erroDe(() => autenticar({ tokenAcesso: 'outro' }));
    expect(erro.codigo).toBe('NAO_AUTENTICADO');
  });

  it.each(['sem-sid', 'sessao-encerrada'])(
    'token %s: NAO_AUTENTICADO, como nas rotas',
    async (token) => {
      const erro = await erroDe(() => autenticar({ tokenAcesso: token }));
      expect(erro.codigo).toBe('NAO_AUTENTICADO');
    },
  );

  it('token do Super Admin: ACESSO_NEGADO', async () => {
    const erro = await erroDe(() => autenticar({ tokenAcesso: 'admin' }));
    expect(erro.codigo).toBe('ACESSO_NEGADO');
  });
});
