import type { ConsultaSessaoAtiva } from '../../src/compartilhado/autenticacao/sessao-ativa.porta';
import { assinarToken } from './controlador-acesso-teste';

/**
 * `sid` reservado aos testes de integração que assinam o token à mão, sem passar pelo login.
 * Só o harness de teste o aceita (veja `comSessaoFixaDeTeste`); em produção não existe sessão assim.
 */
export const SID_DE_TESTE = 'eeeeeeeeeeeeeeeeeeeeeeee';

/** Aceita o `sid` reservado e deixa o resto (sessões de login de verdade) com a consulta real. */
export function comSessaoFixaDeTeste(
  real: ConsultaSessaoAtiva,
): ConsultaSessaoAtiva {
  return {
    estaAtiva: (sid, usuarioId) =>
      sid === SID_DE_TESTE
        ? Promise.resolve(true)
        : real.estaAtiva(sid, usuarioId),
  };
}

/** Como `assinarToken`, com o `sid` reservado: para as rotas que o teste chama sem fazer login. */
export function assinarTokenDeTeste(
  conteudo: object,
  opcoes?: Parameters<typeof assinarToken>[1],
): string {
  return assinarToken({ ...conteudo, sid: SID_DE_TESTE }, opcoes);
}
