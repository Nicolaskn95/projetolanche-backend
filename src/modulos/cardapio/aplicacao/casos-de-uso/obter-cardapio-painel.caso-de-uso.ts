import type { CardapioPainel } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { emOrdemDeNome, noPainel } from '../../dominio/grupo-opcoes';
import { emOrdem } from '../../dominio/ordenacao';
import type { RepositorioCategorias } from '../portas/repositorio-categorias.porta';
import type { RepositorioGruposOpcoes } from '../portas/repositorio-grupos-opcoes.porta';

/**
 * Cardápio completo da loja da sessão para a tela de gestão (RF08): todas as categorias, ativas e
 * inativas, por `ordem`, e os grupos de opções por nome. Produtos saem vazios até a fatia B9.
 */
export class ObterCardapioPainel {
  constructor(
    private readonly categorias: RepositorioCategorias,
    private readonly grupos: RepositorioGruposOpcoes,
  ) {}

  async obter(tenantId: TenantId): Promise<CardapioPainel> {
    return {
      categorias: emOrdem(await this.categorias.listar(tenantId)),
      produtos: [],
      gruposOpcoes: emOrdemDeNome(await this.grupos.listar(tenantId)).map(
        noPainel,
      ),
    };
  }
}
