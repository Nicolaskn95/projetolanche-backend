import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioPagamentos } from '../../src/modulos/pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import {
  SITUACAO_INICIAL_PAGAMENTO,
  type PagamentoPix,
  type PagamentoPixNovo,
} from '../../src/modulos/pagamentos/dominio/pagamento-pix';
import { proximoId } from './ids';

/** Pagamentos em memória, separados por loja como o filtro `tenantId` do MongoDB. */
export class RepositorioPagamentosMemoria implements RepositorioPagamentos {
  pagamentos: (PagamentoPix & { readonly tenantId: TenantId })[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  inserir(tenantId: TenantId, pagamento: PagamentoPixNovo): Promise<void> {
    this.aoGravar();
    this.pagamentos.push({
      ...pagamento,
      id: proximoId(),
      situacao: SITUACAO_INICIAL_PAGAMENTO,
      tenantId,
    });
    return Promise.resolve();
  }

  buscarPorPedido(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<PagamentoPix | null> {
    const achado = this.pagamentos.find(
      (p) => p.tenantId === tenantId && p.pedidoId === pedidoId,
    );
    if (achado === undefined) return Promise.resolve(null);
    const { tenantId: _tenantId, ...pagamento } = achado;
    return Promise.resolve(pagamento);
  }
}
