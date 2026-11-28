import type { EnderecoEntrega } from '../../src/contratos';
import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type {
  PedidoDoCliente,
  RepositorioClientes,
} from '../../src/modulos/clientes/aplicacao/portas/repositorio-clientes.porta';
import type { PosicaoCursor } from '../../src/compartilhado/paginacao/cursor';
import type { Cliente } from '../../src/modulos/clientes/dominio/cliente';
import { proximoId } from './ids';
import { paginaEmMemoria } from './pagina-em-memoria';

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
      ...(this.buscarPorWhatsapp(tenantId, whatsapp)?.enderecos ?? []),
    ]);
  }

  registrarPedido(
    tenantId: TenantId,
    whatsapp: string,
    { nome, ultimoPedidoEm, enderecosNovos }: PedidoDoCliente,
  ): Promise<string> {
    this.aoGravar();
    let cliente = this.buscarPorWhatsapp(tenantId, whatsapp);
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

  buscar(tenantId: TenantId, clienteId: string): Promise<Cliente | null> {
    const cliente = this.clientes.find(
      (c) => c.tenantId === tenantId && c.id === clienteId,
    );
    return Promise.resolve(cliente === undefined ? null : paraCliente(cliente));
  }

  listarPagina(
    tenantId: TenantId,
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<Cliente[]> {
    const daLoja = this.clientes.filter((c) => c.tenantId === tenantId);
    return Promise.resolve(
      paginaEmMemoria(daLoja, (c) => c.ultimoPedidoEm, depoisDe, limite).map(
        paraCliente,
      ),
    );
  }

  private buscarPorWhatsapp(tenantId: TenantId, whatsapp: string) {
    return this.clientes.find(
      (c) => c.tenantId === tenantId && c.whatsapp === whatsapp,
    );
  }
}

function paraCliente({
  id,
  nome,
  whatsapp,
  totalPedidos,
  ultimoPedidoEm,
}: ClienteMemoria): Cliente {
  return { id, nome, whatsapp, totalPedidos, ultimoPedidoEm };
}
