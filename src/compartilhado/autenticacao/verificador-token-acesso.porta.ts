import type { ConteudoTokenAcesso } from '../../contratos';

/** Confere o token de acesso (ARQUITETURA.md, seção 5.2). */
export interface VerificadorTokenAcesso {
  /** Conteúdo do token válido; null se malformado, de assinatura inválida ou expirado. */
  verificar(token: string): ConteudoTokenAcesso | null;
}

export const VERIFICADOR_TOKEN_ACESSO = Symbol('VERIFICADOR_TOKEN_ACESSO');
