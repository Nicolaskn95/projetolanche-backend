import type { FaixaDistancia, ModoEntrega } from '../../src/contratos';
import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type {
  ConfiguracaoEntregaGravada,
  ConfiguracaoEntregaLoja,
} from '../../src/modulos/lojas/aplicacao/portas/configuracao-entrega-loja.porta';

export const CONFIGURACAO_ENTREGA_PADRAO: ConfiguracaoEntregaGravada = {
  modoEntrega: 'bairro',
  pontoLoja: null,
  faixas: [],
};

/** `ConfiguracaoEntregaLoja` em memória: cada loja precisa ser registrada; ausência = loja removida. */
export class ConfiguracaoEntregaLojaMemoria implements ConfiguracaoEntregaLoja {
  readonly lojas = new Map<TenantId, ConfiguracaoEntregaGravada>();

  registrar(
    tenantId: TenantId,
    inicial: Partial<ConfiguracaoEntregaGravada> = {},
  ): void {
    this.lojas.set(tenantId, { ...CONFIGURACAO_ENTREGA_PADRAO, ...inicial });
  }

  obter(tenantId: TenantId): Promise<ConfiguracaoEntregaGravada | null> {
    return Promise.resolve(this.lojas.get(tenantId) ?? null);
  }

  gravarFaixas(
    tenantId: TenantId,
    faixas: readonly FaixaDistancia[],
  ): Promise<ConfiguracaoEntregaGravada | null> {
    return this.alterar(tenantId, { faixas });
  }

  gravarModo(
    tenantId: TenantId,
    modoEntrega: ModoEntrega,
  ): Promise<ConfiguracaoEntregaGravada | null> {
    return this.alterar(tenantId, { modoEntrega });
  }

  private alterar(
    tenantId: TenantId,
    alteracao: Partial<ConfiguracaoEntregaGravada>,
  ): Promise<ConfiguracaoEntregaGravada | null> {
    const atual = this.lojas.get(tenantId);
    if (!atual) return Promise.resolve(null);
    const nova = { ...atual, ...alteracao };
    this.lojas.set(tenantId, nova);
    return Promise.resolve(nova);
  }
}
