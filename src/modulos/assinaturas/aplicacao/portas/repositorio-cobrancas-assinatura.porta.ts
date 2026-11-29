import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** Uma mensalidade aprovada no Mercado Pago (coleção `cobrancas_assinatura`, seção 4.15). */
export interface CobrancaAprovada {
  readonly tenantId: TenantId;
  readonly idCobranca: string;
  readonly idAssinatura: string;
  /** Centavos aprovados. */
  readonly valor: number;
  readonly cobradaEm: Date;
}

export interface RepositorioCobrancasAssinatura {
  /** Grava a cobrança; devolve `false` se ela já estava gravada (a mesma notificada N vezes, RNF10). */
  registrar(cobranca: CobrancaAprovada): Promise<boolean>;
}

export const REPOSITORIO_COBRANCAS_ASSINATURA = Symbol(
  'REPOSITORIO_COBRANCAS_ASSINATURA',
);
