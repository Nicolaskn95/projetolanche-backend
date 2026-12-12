import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import type { EnvioWhatsapp } from '../../../whatsapp/aplicacao/portas/envio-whatsapp.porta';
import { decisaoDoEnvio } from '../../dominio/mensagem-status';
import { textoDaMensagemEntregador } from '../../dominio/mensagem-entregador';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';
import type { ResultadoMensagemStatus } from './enviar-mensagem-status.caso-de-uso';

/**
 * Job `mensagem-entregador` (seção 11.25): manda ao WhatsApp da cópia do entregador gravada no
 * pedido o endereço, o cliente e o valor a cobrar (RF28); no modo raio, também o link do mapa (p24). As coordenadas vão só no texto. Pedido de outra loja, inexistente, sem
 * entregador ou sem endereço: nada é enviado (RNF14). Os dados do cliente vão só ao entregador e
 * nunca a log (RNF13).
 */
export class EnviarMensagemEntregador {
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
    if (pedido === null || pedido.entregador === null) return null;
    const { nome, whatsapp } = pedido.cliente;
    if (pedido.endereco === null || nome === null || whatsapp === null) {
      return null;
    }
    const loja = await this.lojas.obter(tenantId);
    const texto = textoDaMensagemEntregador({
      loja: loja.nome,
      numero: pedido.numero,
      cliente: { nome, whatsapp },
      endereco: pedido.endereco,
      formaPagamento: pedido.formaPagamento,
      total: pedido.total,
      trocoPara: pedido.trocoPara,
      pontoEntrega:
        pedido.calculoEntrega === null
          ? null
          : pedido.calculoEntrega.pontoEntrega,
    });
    const resultado = await this.envio.enviar(
      tenantId,
      pedido.entregador.whatsapp,
      texto,
    );
    return { decisao: decisaoDoEnvio(resultado), numeroPedido: pedido.numero };
  }
}
