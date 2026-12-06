import { ErroAplicacao } from '../../../../compartilhado/erros/erro-aplicacao';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { cancelamentoPorFaltaDeResposta } from '../../dominio/mudanca-status';
import type { MudancaNoPainel, MontarMudanca } from '../mudanca-no-painel';
import type { NotificadorPedidos } from '../portas/notificador-pedidos.porta';

/** O pedido não está em `novo` com o limite vencido: não há o que cancelar. */
class SemCancelamento extends Error {}

const montar: MontarMudanca = (pedido, em) => {
  const mudanca = cancelamentoPorFaltaDeResposta(pedido, em);
  if (mudanca === null) throw new SemCancelamento();
  return mudanca;
};

/**
 * Job `cancelar-por-falta-de-resposta` (RF37, seção 5.7; B70), pelo mesmo encerramento da recusa:
 * numa transação, o pedido ainda `novo` com o limite de aceite vencido passa a `cancelado` (origem
 * `falta_resposta`, motivo do RF37), o PIX `aprovado` a `estorno_pendente` (seção 11.19) e o uso do
 * cupom é devolvido (seção 11.29); depois, estorno, `pedido:atualizado` e mensagem ao cliente, e por
 * fim `pedido:cancelado_automaticamente` (RF38). Pedido sumido, fora de `novo`, com o limite ainda
 * não vencido ou já mudado por outra ação ou execução: nada muda e o job termina sem erro (RNF10).
 * Não olha horário, pausa nem bloqueio da loja.
 */
export class CancelarPorFaltaDeResposta {
  constructor(
    private readonly mudanca: Pick<MudancaNoPainel, 'encerrado'>,
    private readonly notificador: Pick<
      NotificadorPedidos,
      'pedidoCanceladoAutomaticamente'
    >,
  ) {}

  async executar(tenantId: TenantId, pedidoId: string): Promise<void> {
    try {
      const { pedido, pagamento } = await this.mudanca.encerrado(
        tenantId,
        pedidoId,
        montar,
      );
      this.notificador.pedidoCanceladoAutomaticamente(
        tenantId,
        pedido,
        pagamento,
      );
    } catch (erro) {
      if (erro instanceof SemCancelamento || erro instanceof ErroAplicacao) {
        return;
      }
      throw erro;
    }
  }
}
