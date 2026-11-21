import { Controller } from '@nestjs/common';

import {
  rotaCriarPedido,
  type CriarPedidoEntrada,
  type ParametrosLojaPublica,
  type PedidoPublico,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { CriarPedido } from '../../aplicacao/casos-de-uso/criar-pedido.caso-de-uso';

/** Pedido do cliente final; a loja vem só do slug do caminho (seção 5.3), nunca do corpo. */
@Controller()
export class PedidosPublicoControlador {
  constructor(private readonly criarPedido: CriarPedido) {}

  @Rota(rotaCriarPedido)
  criar(
    @Entrada(rotaCriarPedido, 'parametros') { slug }: ParametrosLojaPublica,
    @Entrada(rotaCriarPedido, 'corpo') entrada: CriarPedidoEntrada,
  ): Promise<PedidoPublico> {
    return this.criarPedido.executar(slug, entrada);
  }
}
