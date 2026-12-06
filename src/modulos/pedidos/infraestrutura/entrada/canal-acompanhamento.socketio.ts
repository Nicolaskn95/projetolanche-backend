import { Inject } from '@nestjs/common';
import { WebSocketGateway, type OnGatewayInit } from '@nestjs/websockets';
import type { Namespace } from 'socket.io';

import {
  autenticacaoCanalAcompanhamentoSchema,
  canalAcompanhamento,
  type AutenticacaoCanalAcompanhamento,
} from '../../../../contratos';
import type { ConexaoAceita } from '../../../../compartilhado/tempo-real/conexao-canal';
import { protegerCanal } from '../../../../compartilhado/tempo-real/conexao-canal';
import { salaDoPedido } from '../../../../compartilhado/tempo-real/salas';
import {
  RELOGIO,
  type Relogio,
} from '../../../../compartilhado/tempo/relogio.porta';
import {
  RESOLUCAO_TENANT,
  type ResolucaoTenant,
} from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import { pedidoDoAcompanhamento } from '../../aplicacao/pedido-do-acompanhamento';
import {
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from '../../aplicacao/portas/repositorio-pedidos.porta';

/**
 * Canal `/acompanhamento` do cliente (RF17): a mesma busca de rotaObterPedidoAcompanhamento, com a
 * loja do slug e o pedido pelo token dentro dela (LOJA_NAO_ENCONTRADA, PEDIDO_NAO_ENCONTRADO;
 * RNF14). A conexão entra na sala do pedido e não tem prazo: o token é a credencial da página.
 */
@WebSocketGateway({ namespace: canalAcompanhamento.namespace })
export class CanalAcompanhamentoSocketio implements OnGatewayInit<Namespace> {
  constructor(
    @Inject(RESOLUCAO_TENANT) private readonly resolucao: ResolucaoTenant,
    @Inject(REPOSITORIO_PEDIDOS) private readonly pedidos: RepositorioPedidos,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  afterInit(canal: Namespace): void {
    protegerCanal(
      canal,
      autenticacaoCanalAcompanhamentoSchema,
      (auth) => this.autenticar(auth),
      this.relogio,
    );
  }

  private async autenticar({
    slug,
    tokenAcompanhamento,
  }: AutenticacaoCanalAcompanhamento): Promise<ConexaoAceita> {
    const { pedido } = await pedidoDoAcompanhamento(
      this.resolucao,
      this.pedidos,
      slug,
      tokenAcompanhamento,
    );
    return { salas: [salaDoPedido(pedido.id)], expiraEm: null };
  }
}
