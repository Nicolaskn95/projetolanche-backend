import type { SituacaoLoja } from '../../contratos';
import type { TenantId } from '../tenant/tenant-id';

/**
 * O que a guarda do painel somente leitura precisa saber da loja. O módulo lojas a atende
 * com a porta `ConsultaSituacaoLoja` (`SituacaoLoja.obter`); `null` se a loja não existe mais.
 */
export interface ConsultaSituacaoPainel {
  obter(
    tenantId: TenantId,
  ): Promise<{ readonly situacao: SituacaoLoja } | null>;
}

export const SITUACAO_PAINEL = Symbol('SITUACAO_PAINEL');
