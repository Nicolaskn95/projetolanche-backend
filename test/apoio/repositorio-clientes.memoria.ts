import type { EnderecoEntrega } from '../../src/contratos';
import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type {
  PedidoDoCliente,
  RepositorioClientes,
} from '../../src/modulos/clientes/aplicacao/portas/repositorio-clientes.porta';
import { proximoId } from './ids';

export interface ClienteMemoria {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly whatsapp: string;
  nome: string;
  enderecos: EnderecoEntrega[];
  totalPedidos: number;
  ultimoPedidoEm: Date;
}

/** Clientes em memória, um por WhatsApp em cada loja, como o índice único do MongoDB. */
export class RepositorioClientesMemoria implements RepositorioClientes {
  clientes: ClienteMemoria[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  enderecosDe(
    tenantId: TenantId,
    whatsapp: string,
  ): Promise<EnderecoEntrega[]> {
    return Promise.resolve([
      ...(this.buscar(tenantId, whatsapp)?.enderecos ?? []),
    ]);
  }

  registrarPedido(
    tenantId: TenantId,
    whatsapp: string,
    { nome, ultimoPedidoEm, enderecosNovos }: PedidoDoCliente,
  ): Promise<string> {
    this.aoGravar();
    let cliente = this.buscar(tenantId, whatsapp);
    if (cliente === undefined) {
      cliente = {
        id: proximoId(),
        tenantId,
        whatsapp,
        nome,
        enderecos: [],
        totalPedidos: 0,
        ultimoPedidoEm,
      };
      this.clientes.push(cliente);
    }
    cliente.nome = nome;
    cliente.ultimoPedidoEm = ultimoPedidoEm;
    cliente.totalPedidos += 1;
    cliente.enderecos.push(...enderecosNovos);
    return Promise.resolve(cliente.id);
  }

  private buscar(tenantId: TenantId, whatsapp: string) {
    return this.clientes.find(
      (c) => c.tenantId === tenantId && c.whatsapp === whatsapp,
    );
  }
}
