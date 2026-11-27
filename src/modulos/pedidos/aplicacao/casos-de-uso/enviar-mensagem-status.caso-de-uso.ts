import type { StatusPedido } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../lojas/aplicacao/portas/lojas-para-pedido.porta';
import type { EnvioWhatsapp } from '../../../whatsapp/aplicacao/portas/envio-whatsapp.porta';
import {
  decisaoDoEnvio,
  linkDoPedido,
  textoDaMensagemStatus,
  type DecisaoDoEnvio,
} from '../../dominio/mensagem-status';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** O que o envio decidiu, para o consumidor registrar ou repetir (nunca texto, telefone nem link, RNF13). */
export interface ResultadoMensagemStatus {
  readonly decisao: DecisaoDoEnvio;
  readonly numeroPedido: number;
}

/**
 * Job `mensagem-status` (seção 11.24): o texto é do `status` do job, mesmo que o pedido já tenha
 * avançado. Pedido de outra loja, inexistente ou sem WhatsApp (anonimizado, RNF09): nada é
 * enviado (RNF14). Nenhum dado do pedido muda.
 */
export class EnviarMensagemStatus {
  constructor(
    private readonly pedidos: Pick<RepositorioPedidos, 'buscar'>,
    private readonly lojas: LojasParaPedido,
    private readonly envio: EnvioWhatsapp,
    private readonly urlFrontend: string,
  ) {}

  async executar(
    tenantId: TenantId,
    pedidoId: string,
    status: StatusPedido,
  ): Promise<ResultadoMensagemStatus | null> {
    const pedido = await this.pedidos.buscar(tenantId, pedidoId);
    const whatsapp: string | null =
      pedido === null ? null : pedido.cliente.whatsapp;
    if (pedido === null || whatsapp === null) return null;
    const loja = await this.lojas.obter(tenantId);
    const texto = textoDaMensagemStatus(status, {
      loja: loja.nome,
      numero: pedido.numero,
      link: linkDoPedido(
        this.urlFrontend,
        loja.slug,
        pedido.tokenAcompanhamento,
      ),
      previsaoEm: pedido.previsaoEm,
      motivoCancelamento: pedido.motivoCancelamento,
    });
    const resultado = await this.envio.enviar(tenantId, whatsapp, texto);
    return { decisao: decisaoDoEnvio(resultado), numeroPedido: pedido.numero };
  }
}
