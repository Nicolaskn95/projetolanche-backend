import type { ListaCupons, SalvarCupomEntrada } from '../../../../contratos';
import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  cupomNaoEncontrado,
  normalizarCodigoCupom,
  type Cupom,
  type DadosCupom,
} from '../../dominio/cupom';
import type { RepositorioCupons } from '../portas/repositorio-cupons.porta';
import type { RepositorioUsosCupom } from '../portas/repositorio-usos-cupom.porta';

function paraDados(entrada: SalvarCupomEntrada): DadosCupom {
  return { ...entrada, codigo: normalizarCodigoCupom(entrada.codigo) };
}

function existente(cupom: Cupom | null): Cupom {
  if (cupom === null) throw cupomNaoEncontrado();
  return cupom;
}

/**
 * Cupons da loja da sessão (RF27, seção 5.5). Cupom de outra loja é tratado como inexistente:
 * CUPOM_NAO_ENCONTRADO (RNF14). Ativar ou desativar com o mesmo valor não é erro (RNF10).
 */
export class GerirCupons {
  constructor(
    private readonly repositorio: RepositorioCupons,
    private readonly usos: RepositorioUsosCupom,
    private readonly unidade: UnidadeTrabalho,
  ) {}

  async listar(tenantId: TenantId): Promise<ListaCupons> {
    return { cupons: await this.repositorio.listar(tenantId) };
  }

  criar(tenantId: TenantId, entrada: SalvarCupomEntrada): Promise<Cupom> {
    return this.repositorio.inserir(tenantId, paraDados(entrada));
  }

  async editar(
    tenantId: TenantId,
    cupomId: string,
    entrada: SalvarCupomEntrada,
  ): Promise<Cupom> {
    return existente(
      await this.repositorio.atualizar(tenantId, cupomId, paraDados(entrada)),
    );
  }

  async alterarAtivo(
    tenantId: TenantId,
    cupomId: string,
    ativo: boolean,
  ): Promise<Cupom> {
    return existente(
      await this.repositorio.alterarAtivo(tenantId, cupomId, ativo),
    );
  }

  /**
   * O cupom e os usos dele saem juntos (seção 4.16); os pedidos guardam a cópia do cupom e não mudam.
   * Cupom inexistente: nada é removido.
   */
  excluir(tenantId: TenantId, cupomId: string): Promise<void> {
    return this.unidade.executar(async () => {
      existente(await this.repositorio.excluir(tenantId, cupomId));
      await this.usos.removerDoCupom(tenantId, cupomId);
    });
  }
}
