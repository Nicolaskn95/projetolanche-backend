import type { AutenticacaoCanalPainel } from '../../contratos';
import { acessoNegado, naoAutenticado } from '../autenticacao/erros-acesso';
import { exigirSessaoAtiva } from '../autenticacao/exigir-sessao-ativa';
import type { ConsultaSessaoAtiva } from '../autenticacao/sessao-ativa.porta';
import type { VerificadorTokenAcesso } from '../autenticacao/verificador-token-acesso.porta';
import { tenantIdDe } from '../tenant/tenant-id';
import type { ConexaoAceita } from './conexao-canal';
import { salaDaLoja, salaDaSessao } from './salas';

/**
 * Canal `/painel` (RF09, RNF08): o mesmo verificador e a mesma conferência de sessão das rotas.
 * Token inválido ou expirado, sem `sid` ou de sessão encerrada é NAO_AUTENTICADO; papel diferente
 * de lojista, ACESSO_NEGADO. A conexão entra na sala da loja do token e na da sessão (só para
 * derrubá-la quando a sessão for encerrada, RF39), e termina no `exp` do token (seção 11.12).
 */
export function autenticarPainel(
  verificador: VerificadorTokenAcesso,
  sessoes: ConsultaSessaoAtiva,
) {
  return async ({
    tokenAcesso,
  }: AutenticacaoCanalPainel): Promise<ConexaoAceita> => {
    const verificado = verificador.verificar(tokenAcesso);
    if (verificado === null) throw naoAutenticado();
    const { conteudo, expiraEm } = verificado;
    if (conteudo.papel !== 'lojista') throw acessoNegado();
    const sid = await exigirSessaoAtiva(sessoes, conteudo);
    return {
      salas: [salaDaLoja(tenantIdDe(conteudo.tenantId)), salaDaSessao(sid)],
      expiraEm,
    };
  };
}
