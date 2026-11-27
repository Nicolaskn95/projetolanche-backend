import type {
  ListaEntregadores,
  SalvarEntregadorEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  entregadorNaoEncontrado,
  paraDespacho,
  type Entregador,
  type ResultadoEntregador,
} from '../../dominio/entregador';
import type { EntregadoresParaPedido } from '../portas/entregadores-para-pedido.porta';
import type { RepositorioEntregadores } from '../portas/repositorio-entregadores.porta';

/**
 * Entregadores da loja da sessão (RF28) e a porta EntregadoresParaPedido. Entregador de outra
 * loja é tratado como inexistente: ENTREGADOR_NAO_ENCONTRADO (RNF14).
 */
export class GerirEntregadores implements EntregadoresParaPedido {
  constructor(private readonly repositorio: RepositorioEntregadores) {}

  async listar(tenantId: TenantId): Promise<ListaEntregadores> {
    return { entregadores: await this.repositorio.listar(tenantId) };
  }

  criar(
    tenantId: TenantId,
    entrada: SalvarEntregadorEntrada,
  ): Promise<Entregador> {
    return this.repositorio.inserir(tenantId, entrada);
  }

  /** Repetir o mesmo valor não é erro: o resultado é o mesmo (RNF10). */
  async alterarAtivo(
    tenantId: TenantId,
    entregadorId: string,
    ativo: boolean,
  ): Promise<Entregador> {
    const alterado = await this.repositorio.alterarAtivo(
      tenantId,
      entregadorId,
      ativo,
    );
    if (alterado === null) throw entregadorNaoEncontrado();
    return alterado;
  }

  async listarDaLoja(
    tenantId: TenantId,
  ): Promise<Pick<Entregador, 'id' | 'nome' | 'ativo'>[]> {
    const entregadores = await this.repositorio.listar(tenantId);
    return entregadores.map(({ id, nome, ativo }) => ({ id, nome, ativo }));
  }

  async obter(
    tenantId: TenantId,
    entregadorId: string,
  ): Promise<ResultadoEntregador> {
    return paraDespacho(await this.repositorio.buscar(tenantId, entregadorId));
  }
}
