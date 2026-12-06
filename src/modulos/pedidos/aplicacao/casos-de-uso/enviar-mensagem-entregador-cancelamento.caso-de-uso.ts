import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import type { EnvioWhatsapp } from '../../../whatsapp/aplicacao/portas/envio-whatsapp.porta';
import { decisaoDoEnvio } from '../../dominio/mensagem-status';
import { textoDoAvisoDeCancelamentoAoEntregador } from '../../dominio/mensagem-entregador-cancelamento';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';
import type { ResultadoMensagemStatus } from './enviar-mensagem-status.caso-de-uso';

/**
 * Job `mensagem-entregador-cancelamento` (RF28 ampliado): avisa o WhatsApp da cópia do entregador
 * gravada no pedido de que a entrega foi cancelada, com o motivo. Pedido de outra loja, inexistente,
 * fora de `cancelado` ou sem entregador: nada é enviado (RNF14). Nenhum dado do cliente vai na
 * mensagem nem a log (RNF13).
 */
export class EnviarMensagemEntregadorCancelamento {
  constructor(
    private readonly pedidos: Pick<RepositorioPedidos, 'buscar'>,
    private readonly lojas: Pick<LojasParaPedido, 'obter'>,
    private readonly envio: EnvioWhatsapp,
  ) {}

  async executar(
    tenantId: TenantId,
    pedidoId: string,
  ): Promise<ResultadoMensagemStatus | null> {
    const pedido = await this.pedidos.buscar(tenantId, pedidoId);
    if (pedido === null || pedido.status !== 'cancelado') return null;
    const { entregador, motivoCancelamento: motivo } = pedido;
    if (entregador === null || motivo === null) return null;
    const loja = await this.lojas.obter(tenantId);
    const texto = textoDoAvisoDeCancelamentoAoEntregador({
      loja: loja.nome,
      numero: pedido.numero,
      motivo,
    });
    const resultado = await this.envio.enviar(
      tenantId,
      entregador.whatsapp,
      texto,
    );
    return { decisao: decisaoDoEnvio(resultado), numeroPedido: pedido.numero };
  }
}
