import { Logger } from '@nestjs/common';

import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import { fabricaErro } from '../../../../compartilhado/erros/erro-aplicacao';
import { comCampos } from '../../../../compartilhado/observabilidade/campos-registro';
import { MENSAGEM_CLIENTE_COM_PEDIDO_EM_ANDAMENTO } from '../../../../contratos';
import type { Clientes } from '../../../clientes/aplicacao/portas/clientes.porta';
import { clienteNaoEncontrado } from '../../../clientes/dominio/cliente';
import { exclusaoRecusada } from '../../../clientes/dominio/exclusao-de-dados';
import type { CuponsParaPedido } from '../../../cupons/aplicacao/portas/cupons-para-pedido.porta';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

const registro = new Logger('ExcluirDadosCliente');

const clienteComPedidoEmAndamento = fabricaErro(
  'CLIENTE_COM_PEDIDO_EM_ANDAMENTO',
  MENSAGEM_CLIENTE_COM_PEDIDO_EM_ANDAMENTO,
);

/**
 * Exclusão dos dados do cliente a pedido dele, feita pelo lojista (RNF09; E7-1 a, E7-2 a, E7-3 a;
 * seção 11.45). Numa só unidade de trabalho: recusa se algum pedido não terminou, anonimiza o
 * cliente, os pedidos dele (inclusive o motivo do cancelamento, G2) e os usos de cupom desses pedidos. Vive em `pedidos`, como o histórico do
 * cliente, para `clientes` não importar `pedidos` (seção 2.9). Cliente de outra loja ou já excluído
 * é CLIENTE_NAO_ENCONTRADO (RNF14). A anonimização do cliente vem antes da dos pedidos: ela toma
 * o documento que um pedido simultâneo também grava, e a transação concorrente é repetida. O log leva só tenantId e o id do cliente, sem nome nem número (G4).
 */
export class ExcluirDadosCliente {
  constructor(
    private readonly clientes: Pick<Clientes, 'anonimizar'>,
    private readonly pedidos: Pick<
      RepositorioPedidos,
      'statusDoCliente' | 'anonimizarDoCliente'
    >,
    private readonly cupons: Pick<CuponsParaPedido, 'anonimizarUsos'>,
    private readonly unidade: UnidadeTrabalho,
    private readonly relogio: Relogio,
  ) {}

  executar(tenantId: TenantId, clienteId: string): Promise<void> {
    return this.unidade.executar(async () => {
      const status = await this.pedidos.statusDoCliente(tenantId, clienteId);
      if (exclusaoRecusada(status)) throw clienteComPedidoEmAndamento();
      const excluido = await this.clientes.anonimizar(
        tenantId,
        clienteId,
        this.relogio.agora(),
      );
      if (!excluido) throw clienteNaoEncontrado();
      const pedidoIds = await this.pedidos.anonimizarDoCliente(
        tenantId,
        clienteId,
      );
      await this.cupons.anonimizarUsos(tenantId, pedidoIds);
      registro.log(
        comCampos('Dados do cliente excluídos.', { tenantId, clienteId }),
      );
    });
  }
}
