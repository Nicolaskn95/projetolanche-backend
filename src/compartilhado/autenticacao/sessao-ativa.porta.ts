/**
 * O que a guarda do token e o canal `/painel` precisam saber da sessão (RF39): se a sessão do
 * `sid` existe, é do usuário do token e ainda vale. O módulo autenticacao a atende; a leitura é
 * pelo `_id`, sem cache, para o efeito de encerrar a sessão ser imediato.
 */
export interface ConsultaSessaoAtiva {
  estaAtiva(sid: string, usuarioId: string): Promise<boolean>;
}

export const SESSAO_ATIVA = Symbol('SESSAO_ATIVA');
