import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { PagamentosPix } from '../../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import type { PagamentoDaNotificacao } from '../../../pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import type { AgendadorPix } from '../portas/agendador-pix.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** Quantos jobs a varredura pediu, para o consumidor registrar no log. */
export interface ResultadoVarredura {
  readonly expiracoes: number;
  readonly estornos: number;
}

/**
 * Job `varrer-pagamentos` (seção 11.18): a proteção que garante a seção 5.4 quando um agendamento
 * se perde (ex: Redis fora do ar na criação). Pede o job de expiração dos `pendente` vencidos e o
 * de estorno dos `estorno_pendente`. O `jobId` fixo do agendador faz o BullMQ ignorar o pedido de
 * quem já tem job, então varrer duas vezes não repete nada. Cada job leva o `tenantId` do
 * próprio pagamento (RNF14).
 */
export class VarrerPagamentosPix {
  constructor(
    private readonly pagamentos: Pick<PagamentosPix, 'listarParaVarredura'>,
    private readonly pedidos: Pick<RepositorioPedidos, 'buscar'>,
    private readonly agendador: AgendadorPix,
    private readonly relogio: Relogio,
  ) {}

  async executar(): Promise<ResultadoVarredura> {
    const lista = await this.pagamentos.listarParaVarredura(
      this.relogio.agora(),
    );
    let expiracoes = 0;
    let estornos = 0;
    for (const pagamento of lista) {
      const numero = await this.numeroDoPedido(pagamento);
      if (numero === null) continue;
      if (pagamento.situacao === 'pendente') {
        await this.agendador.agendarExpiracao(
          pagamento.tenantId,
          pagamento.id,
          pagamento.expiraEm,
          numero,
        );
        expiracoes += 1;
      } else {
        await this.agendador.agendarEstorno(
          pagamento.tenantId,
          pagamento.id,
          numero,
        );
        estornos += 1;
      }
    }
    return { expiracoes, estornos };
  }

  /** `null`: pagamento sem pedido, que não deveria existir (seção 4.11); é ignorado. */
  private async numeroDoPedido({
    tenantId,
    pedidoId,
  }: PagamentoDaNotificacao): Promise<number | null> {
    const pedido = await this.pedidos.buscar(tenantId, pedidoId);
    return pedido === null ? null : pedido.numero;
  }
}
