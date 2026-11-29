import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** Dados da conta que o Super Admin cria (RF14, E6-9 (a)): os do cadastro, sem a senha. */
export interface DadosContaLojista {
  readonly nome: string;
  readonly email: string;
  readonly nomeLoja: string;
  readonly slug: string;
}

export interface ContaLojistaCriada {
  readonly tenantId: TenantId;
  readonly usuarioId: string;
}

/**
 * Porta oferecida pelo módulo autenticacao ao módulo administracao (ARQUITETURA-BACKEND.md,
 * seção 2.10).
 */
export interface ContasLojistaParaAdministracao {
  /**
   * Cria a loja, o lojista e a assinatura em teste numa transação, com uma senha aleatória que
   * ninguém conhece (RNF08). E-mail usado: EMAIL_JA_CADASTRADO; slug usado: SLUG_INDISPONIVEL.
   */
  criarSemSenha(dados: DadosContaLojista): Promise<ContaLojistaCriada>;
  /** Grava o token do RF22 e põe o e-mail `conta-criada` na fila `envio-email` (RNF02). */
  enviarLinkDefinirSenha(usuarioId: string): Promise<void>;
}

export const CONTAS_LOJISTA_PARA_ADMINISTRACAO = Symbol(
  'CONTAS_LOJISTA_PARA_ADMINISTRACAO',
);
