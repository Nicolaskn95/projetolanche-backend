import type { ConteudoTokenAcesso } from '../../contratos';

/** Token de acesso válido: o conteúdo e o fim da validade (`exp`). */
export interface TokenAcessoVerificado {
  readonly conteudo: ConteudoTokenAcesso;
  /** O canal `/painel` encerra a conexão neste instante (ARQUITETURA.md, seção 11.12). */
  readonly expiraEm: Date;
}

/** Confere o token de acesso (ARQUITETURA.md, seção 5.2). */
export interface VerificadorTokenAcesso {
  /** Null se malformado, de assinatura inválida, sem `exp` ou expirado. */
  verificar(token: string): TokenAcessoVerificado | null;
}

export const VERIFICADOR_TOKEN_ACESSO = Symbol('VERIFICADOR_TOKEN_ACESSO');
