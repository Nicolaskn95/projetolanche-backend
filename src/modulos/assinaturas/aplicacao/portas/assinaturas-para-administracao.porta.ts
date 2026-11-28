import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Assinatura } from '../../dominio/assinatura';

/** A loja de que se quer a assinatura: o `criadoEm` dela dá o fim do teste, se a assinatura faltar. */
export interface LojaDaAssinatura {
  readonly tenantId: TenantId;
  readonly criadoEm: Date;
}

/** A assinatura de uma loja com o plano como o Super Admin o vê (RF14, RF15). */
export interface AssinaturaParaAdministracao {
  readonly tenantId: TenantId;
  readonly assinatura: Assinatura;
  /** Nome atual do plano; `valorMensal` é o da assinatura. `null` sem plano. */
  readonly plano: {
    readonly id: string;
    readonly nome: string;
    readonly valorMensal: number;
  } | null;
}

/**
 * Porta oferecida pelo módulo assinaturas ao módulo administracao (ARQUITETURA-BACKEND.md,
 * seção 2.10).
 */
export interface AssinaturasParaAdministracao {
  /**
   * A assinatura de cada loja, na ordem recebida, numa consulta por coleção. Quem ainda não tem
   * assinatura (loja anterior à etapa 6) recebe a em teste, que fica gravada.
   */
  listarPorLojas(
    lojas: readonly LojaDaAssinatura[],
  ): Promise<AssinaturaParaAdministracao[]>;
}

export const ASSINATURAS_PARA_ADMINISTRACAO = Symbol(
  'ASSINATURAS_PARA_ADMINISTRACAO',
);
