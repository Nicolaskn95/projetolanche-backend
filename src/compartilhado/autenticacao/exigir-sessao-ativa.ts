import type { ConteudoTokenAcesso } from '../../contratos';
import { naoAutenticado } from './erros-acesso';
import type { ConsultaSessaoAtiva } from './sessao-ativa.porta';

/**
 * Depois da assinatura e da validade do token: a sessão do `sid` tem de estar ativa e ser do `sub`.
 * Token sem `sid` (anterior à rc.3) ou de sessão encerrada é NAO_AUTENTICADO: o front renova o
 * token, e a renovação de sessão encerrada responde SESSAO_INVALIDA (RF39). Devolve o `sid`.
 */
export async function exigirSessaoAtiva(
  sessoes: ConsultaSessaoAtiva,
  conteudo: ConteudoTokenAcesso,
): Promise<string> {
  const { sid, sub } = conteudo;
  if (sid === undefined || !(await sessoes.estaAtiva(sid, sub))) {
    throw naoAutenticado();
  }
  return sid;
}
