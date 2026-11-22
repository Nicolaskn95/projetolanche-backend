import type { UnidadeTrabalho } from '../../../compartilhado/banco/unidade-trabalho.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { PagamentoPix } from '../../pagamentos/dominio/pagamento-pix';
import type { PagamentosPix } from '../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import { destinoDoPagamentoAoEncerrar } from '../dominio/pagamento-do-pedido';
import type { MudancaDeStatus } from '../dominio/mudanca-status';
import type { Pedido } from '../dominio/pedido';
import type { RepositorioPedidos } from './portas/repositorio-pedidos.porta';

/** Uma das atualizações condicionais não valeu: a transação é desfeita (seções 11.18 e 11.19). */
export class EncerramentoNaoAplicado extends Error {}

export type PedidosDoEncerramento = Pick<RepositorioPedidos, 'mudarStatus'>;
export type PagamentosDoEncerramento = Pick<
  PagamentosPix,
  'buscarPorPedido' | 'mudarSituacao'
>;

export interface ResultadoEncerramento {
  readonly estornar: string | null;
  readonly cancelado: PagamentoPix | null;
}

const SEM_PAGAMENTO: ResultadoEncerramento = {
  estornar: null,
  cancelado: null,
};

/**
 * Grava o encerramento do pedido (recusa, cancelamento pelo lojista ou pelo cliente) e, no pedido
 * PIX, a mudança do pagamento na mesma transação: `aprovado` vira `estorno_pendente` (seção
 * 11.19) e `pendente` vira `cancelado` (seção 11.18). Qualquer atualização condicional que não
 * valer desfaz tudo e lança EncerramentoNaoAplicado. Devolve o id do pagamento que pede estorno e
 * o pagamento que passou de `pendente` a `cancelado` (a reconsulta da E3-7 b), para agendar depois
 * da transação; cada um é `null` quando não houve.
 */
export async function gravarEncerramento(
  unidade: UnidadeTrabalho,
  pedidos: PedidosDoEncerramento,
  pagamentos: PagamentosDoEncerramento,
  tenantId: TenantId,
  pedido: Pedido,
  mudanca: MudancaDeStatus,
): Promise<ResultadoEncerramento> {
  return unidade.executar(async () => {
    if (!(await pedidos.mudarStatus(tenantId, pedido.id, mudanca))) {
      throw new EncerramentoNaoAplicado();
    }
    if (pedido.formaPagamento !== 'pix') return SEM_PAGAMENTO;
    const pagamento = await pagamentos.buscarPorPedido(tenantId, pedido.id);
    if (pagamento === null) throw new EncerramentoNaoAplicado();
    const destino = destinoDoPagamentoAoEncerrar(
      pedido.status,
      pagamento.situacao,
    );
    if (destino === null) throw new EncerramentoNaoAplicado();
    const mudou = await pagamentos.mudarSituacao(tenantId, pagamento.id, {
      ...destino,
      em: mudanca.registro.em,
    });
    if (!mudou) throw new EncerramentoNaoAplicado();
    return destino.para === 'estorno_pendente'
      ? { estornar: pagamento.id, cancelado: null }
      : { estornar: null, cancelado: pagamento };
  });
}
