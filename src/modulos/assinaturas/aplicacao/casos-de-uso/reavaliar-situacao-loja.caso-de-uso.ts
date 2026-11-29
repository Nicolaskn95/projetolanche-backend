import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Reavaliação da situação da loja depois de cada gravação da assinatura (seção 11.37). Em B47 a
 * chamada existe sem efeito; a regra (`situacaoDaLoja`) entra em B48, pendente da dúvida E6-12.
 */
export class ReavaliarSituacaoLoja {
  executar(_tenantId: TenantId): Promise<void> {
    return Promise.resolve();
  }
}
