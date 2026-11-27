import type {
  ContagemEntregasPeriodo,
  ContarEntregasPorEntregadorEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { EntregadoresParaPedido } from '../../../entregadores/aplicacao/portas/entregadores-para-pedido.porta';
import {
  contagemDoPeriodo,
  intervaloDoPeriodo,
} from '../../dominio/contagem-entregas';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/**
 * Quantas entregas cada entregador da loja concluiu no período (RF28, E4-4 a e E4-5 a): todos os
 * entregadores do cadastro, com 0 para quem não concluiu nenhuma.
 */
export class ContarEntregasPorEntregador {
  constructor(
    private readonly pedidos: RepositorioPedidos,
    private readonly entregadores: EntregadoresParaPedido,
  ) {}

  async executar(
    tenantId: TenantId,
    { dataInicio, dataFim }: ContarEntregasPorEntregadorEntrada,
  ): Promise<ContagemEntregasPeriodo> {
    const { inicioUtc, fimExclusivoUtc } = intervaloDoPeriodo(
      dataInicio,
      dataFim,
    );
    const [entregadores, totais] = await Promise.all([
      this.entregadores.listarDaLoja(tenantId),
      this.pedidos.contarConcluidosPorEntregador(
        tenantId,
        inicioUtc,
        fimExclusivoUtc,
      ),
    ]);
    return contagemDoPeriodo(dataInicio, dataFim, entregadores, totais);
  }
}
