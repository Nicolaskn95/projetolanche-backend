import {
  DIAS_TESTE_GRATIS,
  type Centavos,
  type SituacaoAssinatura,
} from '../../../contratos';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';

const MS_POR_DIA = 24 * 60 * 60 * 1000;

/**
 * Assinatura do SaaS de uma loja (ARQUITETURA-BANCO.md, seção 4.14; RF15, RF32). `situacao` é a
 * cobrança recorrente no Mercado Pago, não o pagamento da mensalidade.
 */
export interface Assinatura {
  readonly tenantId: TenantId;
  readonly situacao: SituacaoAssinatura;
  readonly fimTeste: Date;
  readonly planoId: string | null;
  /** Centavos; a cópia do valor do plano no momento em que o lojista assinou. */
  readonly valorMensal: Centavos | null;
  readonly proximaCobrancaEm: Date | null;
  readonly idMercadoPago: string | null;
}

/** RF32: o teste grátis dura `DIAS_TESTE_GRATIS` dias a contar da criação da loja. */
export function fimDoTeste(lojaCriadaEm: Date): Date {
  return new Date(lojaCriadaEm.getTime() + DIAS_TESTE_GRATIS * MS_POR_DIA);
}

/** A assinatura de toda loja no início: em teste, sem plano nem cobrança (RF32). */
export function assinaturaEmTeste(
  tenantId: TenantId,
  lojaCriadaEm: Date,
): Assinatura {
  return {
    tenantId,
    situacao: 'sem_assinatura',
    fimTeste: fimDoTeste(lojaCriadaEm),
    planoId: null,
    valorMensal: null,
    proximaCobrancaEm: null,
    idMercadoPago: null,
  };
}
