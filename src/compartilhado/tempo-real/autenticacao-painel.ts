import type { AutenticacaoCanalPainel } from '../../contratos';
import { acessoNegado, naoAutenticado } from '../autenticacao/erros-acesso';
import type { VerificadorTokenAcesso } from '../autenticacao/verificador-token-acesso.porta';
import { tenantIdDe } from '../tenant/tenant-id';
import type { ConexaoAceita } from './conexao-canal';
import { salaDaLoja } from './salas';

/**
 * Canal `/painel` (RF09, RNF08): o mesmo verificador das rotas. Token inválido ou expirado é
 * NAO_AUTENTICADO; papel diferente de lojista, ACESSO_NEGADO. A sala é a da loja do token, e a
 * conexão termina no `exp` dele (ARQUITETURA.md, seção 11.12).
 */
export function autenticarPainel(verificador: VerificadorTokenAcesso) {
  return ({ tokenAcesso }: AutenticacaoCanalPainel): ConexaoAceita => {
    const verificado = verificador.verificar(tokenAcesso);
    if (verificado === null) throw naoAutenticado();
    const { conteudo, expiraEm } = verificado;
    if (conteudo.papel !== 'lojista') throw acessoNegado();
    return { sala: salaDaLoja(tenantIdDe(conteudo.tenantId)), expiraEm };
  };
}
