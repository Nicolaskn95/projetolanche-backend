import {
  DIAS_TESTE_GRATIS,
  DIAS_TOLERANCIA_INADIMPLENCIA,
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
  /**
   * Data da cobrança que a loja tem de pagar a seguir (RF33; E6-4 (a), E6-7 (a)): o fim do teste até o
   * primeiro pagamento aprovado; só avança com pagamento aprovado.
   */
  readonly vencimentoEm: Date;
  /** `vencimentoEm` do último e-mail de aviso enviado; `null` = nenhum (E6-8 (a), seção 4.14). */
  readonly avisoVencimentoEm: Date | null;
}

function somarDias(instante: Date, dias: number): Date {
  return new Date(instante.getTime() + dias * MS_POR_DIA);
}

/** RF32: o teste grátis dura `DIAS_TESTE_GRATIS` dias a contar da criação da loja. */
export function fimDoTeste(lojaCriadaEm: Date): Date {
  return somarDias(lojaCriadaEm, DIAS_TESTE_GRATIS);
}

/** RF33: sem pagamento aprovado até este instante, a loja fica bloqueada. */
export function bloqueioDe(vencimentoEm: Date): Date {
  return somarDias(vencimentoEm, DIAS_TOLERANCIA_INADIMPLENCIA);
}

/** Documento gravado antes da segunda versão, sem vencimento: vale o fim do teste (seção 4.14). */
export function vencimentoGravado(
  vencimentoEm: Date | undefined,
  fimTeste: Date,
): Date {
  return vencimentoEm === undefined ? fimTeste : vencimentoEm;
}

/** Documento gravado antes de B48, sem o aviso: nenhum aviso enviado (seção 4.14). */
export function avisoGravado(aviso: Date | null | undefined): Date | null {
  return aviso === undefined ? null : aviso;
}

/** A assinatura de toda loja no início: em teste, sem plano nem cobrança (RF32). */
export function assinaturaEmTeste(
  tenantId: TenantId,
  lojaCriadaEm: Date,
): Assinatura {
  const fimTeste = fimDoTeste(lojaCriadaEm);
  return {
    tenantId,
    situacao: 'sem_assinatura',
    fimTeste,
    planoId: null,
    valorMensal: null,
    proximaCobrancaEm: null,
    idMercadoPago: null,
    vencimentoEm: fimTeste,
    avisoVencimentoEm: null,
  };
}
