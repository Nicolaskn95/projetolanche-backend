import { Controller } from '@nestjs/common';

import {
  rotaCancelarPedidoCliente,
  rotaCriarPedido,
  rotaObterPedidoAcompanhamento,
  type CriarPedidoEntrada,
  type ParametrosLojaPublica,
  type ParametrosPedidoPublico,
  type PedidoPublico,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { CancelarPedidoCliente } from '../../aplicacao/casos-de-uso/cancelar-pedido-cliente.caso-de-uso';
import { CriarPedido } from '../../aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { ObterPedidoAcompanhamento } from '../../aplicacao/casos-de-uso/obter-pedido-acompanhamento.caso-de-uso';

/**
 * Pedido do cliente final; a loja vem só do slug do caminho (seção 5.3), nunca do corpo. Na página
 * de acompanhamento, o pedido é procurado pelo token dentro da loja do slug (RF17, RNF14).
 */
@Controller()
export class PedidosPublicoControlador {
  constructor(
    private readonly criarPedido: CriarPedido,
    private readonly obterPedido: ObterPedidoAcompanhamento,
    private readonly cancelarPedido: CancelarPedidoCliente,
  ) {}

  @Rota(rotaCriarPedido)
  criar(
    @Entrada(rotaCriarPedido, 'parametros') { slug }: ParametrosLojaPublica,
    @Entrada(rotaCriarPedido, 'corpo') entrada: CriarPedidoEntrada,
  ): Promise<PedidoPublico> {
    return this.criarPedido.executar(slug, entrada);
  }

  @Rota(rotaObterPedidoAcompanhamento, { semCache: true })
  obter(
    @Entrada(rotaObterPedidoAcompanhamento, 'parametros')
    { slug, tokenAcompanhamento }: ParametrosPedidoPublico,
  ): Promise<PedidoPublico> {
    return this.obterPedido.executar(slug, tokenAcompanhamento);
  }

  @Rota(rotaCancelarPedidoCliente)
  cancelar(
    @Entrada(rotaCancelarPedidoCliente, 'parametros')
    { slug, tokenAcompanhamento }: ParametrosPedidoPublico,
  ): Promise<PedidoPublico> {
    return this.cancelarPedido.executar(slug, tokenAcompanhamento);
  }
}
