import type { CardapioPainel } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { emOrdem } from '../../dominio/ordenacao';
import type { RepositorioCategorias } from '../portas/repositorio-categorias.porta';

/**
 * Cardápio completo da loja da sessão para a tela de gestão (RF08): todas as categorias, ativas e
 * inativas, por `ordem`. Produtos e grupos de opções saem vazios até as fatias B8 e B9.
 */
export class ObterCardapioPainel {
  constructor(private readonly categorias: RepositorioCategorias) {}

  async obter(tenantId: TenantId): Promise<CardapioPainel> {
    return {
      categorias: emOrdem(await this.categorias.listar(tenantId)),
      produtos: [],
      gruposOpcoes: [],
    };
  }
}
