import type { ConteudoTokenAcesso } from '../../../../contratos';
import type { TokenAcessoEmitido } from '../../dominio/sessao';

/** Emite o token de acesso de curta duração (JWT, ARQUITETURA.md, seção 5.2). */
export interface EmissorTokenAcesso {
  emitir(conteudo: ConteudoTokenAcesso): TokenAcessoEmitido;
}

export const EMISSOR_TOKEN_ACESSO = Symbol('EMISSOR_TOKEN_ACESSO');
