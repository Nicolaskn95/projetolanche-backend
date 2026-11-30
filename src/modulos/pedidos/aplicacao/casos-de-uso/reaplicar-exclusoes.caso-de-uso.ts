import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { Clientes } from '../../../clientes/aplicacao/portas/clientes.porta';
import type { CuponsParaPedido } from '../../../cupons/aplicacao/portas/cupons-para-pedido.porta';
import {
  anonimizarCliente,
  type PortasAnonimizacao,
} from '../anonimizacao-cliente';
import type { RepositorioPedidos } from '../portas/repositorio-pedidos.porta';

/** Um cliente cujos dados foram excluídos: só os ids, sem dado pessoal (G5). */
export interface ExclusaoRegistrada {
  readonly tenantId: TenantId;
  readonly clienteId: string;
}

/**
 * Depois de restaurar um backup (RNF12), reaplica a exclusão dos dados nos clientes que já tinham
 * sido excluídos (RNF09, gap G5 da auditoria LGPD). Não recusa por pedido em andamento (E7-3 a):
 * a exclusão já foi aceita antes; o backup só a desfez. Um cliente por unidade de trabalho; rodar
 * de novo não muda nada. Devolve quantos clientes foram anonimizados agora.
 */
export class ReaplicarExclusoes {
  private readonly portas: PortasAnonimizacao;

  constructor(
    clientes: Pick<Clientes, 'anonimizar'>,
    pedidos: Pick<RepositorioPedidos, 'anonimizarDoCliente'>,
    cupons: Pick<CuponsParaPedido, 'anonimizarUsos'>,
    private readonly unidade: UnidadeTrabalho,
    private readonly relogio: Relogio,
  ) {
    this.portas = { clientes, pedidos, cupons };
  }

  async executar(exclusoes: readonly ExclusaoRegistrada[]): Promise<number> {
    let reaplicadas = 0;
    for (const { tenantId, clienteId } of exclusoes) {
      const anonimizado = await this.unidade.executar(() =>
        anonimizarCliente(
          this.portas,
          tenantId,
          clienteId,
          this.relogio.agora(),
        ),
      );
      if (anonimizado) reaplicadas += 1;
    }
    return reaplicadas;
  }
}
