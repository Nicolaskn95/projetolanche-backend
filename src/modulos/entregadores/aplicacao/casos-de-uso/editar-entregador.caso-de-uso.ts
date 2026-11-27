import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  entregadorNaoEncontrado,
  type DadosEntregador,
  type Entregador,
} from '../../dominio/entregador';
import type { RepositorioEntregadores } from '../portas/repositorio-entregadores.porta';

/**
 * Edita nome e WhatsApp de um entregador da loja (RF28, E4-3 a). Não muda `ativo` nem a cópia
 * gravada nos pedidos já despachados. Entregador de outra loja é inexistente (RNF14).
 */
export class EditarEntregador {
  constructor(private readonly repositorio: RepositorioEntregadores) {}

  async executar(
    tenantId: TenantId,
    entregadorId: string,
    dados: DadosEntregador,
  ): Promise<Entregador> {
    const editado = await this.repositorio.atualizar(
      tenantId,
      entregadorId,
      dados,
    );
    if (editado === null) throw entregadorNaoEncontrado();
    return editado;
  }
}
