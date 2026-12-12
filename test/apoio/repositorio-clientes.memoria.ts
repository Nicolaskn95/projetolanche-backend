import type { EnderecoEntrega } from '../../src/contratos';
import type { EnderecoSalvo } from '../../src/modulos/clientes/dominio/enderecos';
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
  whatsapp: string | null;
  nome: string | null;
  enderecos: EnderecoSalvo[];
  totalPedidos: number;
  ultimoPedidoEm: Date;
  anonimizadoEm?: Date;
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
    { nome, ultimoPedidoEm, enderecosNovos, pontoDoRepetido }: PedidoDoCliente,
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
    cliente.enderecos = cliente.enderecos.map((endereco) =>
      pontoDoRepetido !== null && mesmoLugar(endereco, pontoDoRepetido)
        ? { ...endereco, pontoEntrega: pontoDoRepetido.pontoEntrega }
        : endereco,
    );
    return Promise.resolve(cliente.id);
  }

  buscar(tenantId: TenantId, clienteId: string): Promise<Cliente | null> {
    const cliente = this.clientes.find(
      (c) => c.tenantId === tenantId && c.id === clienteId && !anonimizado(c),
    );
    return Promise.resolve(cliente === undefined ? null : paraCliente(cliente));
  }

  anonimizar(
    tenantId: TenantId,
    clienteId: string,
    instante: Date,
  ): Promise<boolean> {
    this.aoGravar();
    const cliente = this.clientes.find(
      (c) => c.tenantId === tenantId && c.id === clienteId && !anonimizado(c),
    );
    if (cliente === undefined) return Promise.resolve(false);
    Object.assign(cliente, {
      nome: null,
      whatsapp: null,
      enderecos: [],
      anonimizadoEm: instante,
    });
    return Promise.resolve(true);
  }

  listarPagina(
    tenantId: TenantId,
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<Cliente[]> {
    const daLoja = this.clientes.filter(
      (c) => c.tenantId === tenantId && !anonimizado(c),
    );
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

function mesmoLugar(
  a: Pick<EnderecoEntrega, 'cep' | 'numero' | 'complemento'>,
  b: Pick<EnderecoEntrega, 'cep' | 'numero' | 'complemento'>,
): boolean {
  return (
    a.cep === b.cep && a.numero === b.numero && a.complemento === b.complemento
  );
}

function anonimizado({ anonimizadoEm }: ClienteMemoria): boolean {
  return anonimizadoEm !== undefined;
}

function paraCliente({
  id,
  nome,
  whatsapp,
  totalPedidos,
  ultimoPedidoEm,
}: ClienteMemoria): Cliente {
  return {
    id,
    nome: nome ?? '',
    whatsapp: whatsapp ?? '',
    totalPedidos,
    ultimoPedidoEm,
  };
}
