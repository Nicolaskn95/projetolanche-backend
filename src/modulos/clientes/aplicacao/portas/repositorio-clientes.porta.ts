import type { EnderecoEntrega } from '../../../../contratos';
import type { EnderecoSalvo, PontoDoEndereco } from '../../dominio/enderecos';
import type { PosicaoCursor } from '../../../../compartilhado/paginacao/cursor';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Cliente } from '../../dominio/cliente';

/** O que um pedido muda no cliente da loja. */
export interface PedidoDoCliente {
  readonly nome: string;
  readonly ultimoPedidoEm: Date;
  /** Endereços que ainda não estão salvos, acrescentados no fim da lista. */
  readonly enderecosNovos: readonly EnderecoSalvo[];
  /** O endereço já salvo que o pedido repetiu, com o ponto do pedido (S6-10); `null` se não repetiu ou sem ponto. */
  readonly pontoDoRepetido: PontoDoEndereco | null;
}

export interface RepositorioClientes {
  /** Endereços salvos do cliente da loja com o WhatsApp, na ordem salva; vazio sem cliente. */
  enderecosDe(tenantId: TenantId, whatsapp: string): Promise<EnderecoEntrega[]>;
  /**
   * Cria o cliente da loja com o WhatsApp, se não existe, e grava nele o pedido, somando 1 a
   * `totalPedidos`. Devolve o `_id` do cliente.
   */
  registrarPedido(
    tenantId: TenantId,
    whatsapp: string,
    pedido: PedidoDoCliente,
  ): Promise<string>;
  /** O cliente da loja com o id; `null` se não existir nela (cliente de outra loja, RNF14) ou se foi anonimizado. */
  buscar(tenantId: TenantId, clienteId: string): Promise<Cliente | null>;
  /**
   * Anonimiza o cliente da loja (RNF09): nome e WhatsApp `null`, sem endereços, `anonimizadoEm` no
   * instante; contadores e datas ficam. `false` se não existe na loja ou já está anonimizado.
   */
  anonimizar(
    tenantId: TenantId,
    clienteId: string,
    instante: Date,
  ): Promise<boolean>;
  /**
   * Até `limite` clientes da loja (os anonimizados não entram), do último pedido mais recente para o mais antigo (`_id` decrescente
   * desempata), os que vêm depois da posição (a primeira página com `null`; RF13).
   */
  listarPagina(
    tenantId: TenantId,
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<Cliente[]>;
}

export const REPOSITORIO_CLIENTES = Symbol('REPOSITORIO_CLIENTES');
