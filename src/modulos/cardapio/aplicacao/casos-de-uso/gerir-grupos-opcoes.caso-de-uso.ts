import type {
  AtualizarGrupoOpcoesEntrada,
  CriarGrupoOpcoesEntrada,
  DefinirOpcaoEsgotadaEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import {
  conferirOpcoesEnviadas,
  grupoOpcoesNaoEncontrado,
  noPainel,
  opcaoNaoEncontrada,
  type GrupoOpcoes,
  type GrupoOpcoesNoPainel,
} from '../../dominio/grupo-opcoes';
import type { RepositorioGruposOpcoes } from '../portas/repositorio-grupos-opcoes.porta';

/** Grupo inexistente e grupo de outra loja: GRUPO_OPCOES_NAO_ENCONTRADO. */
function existente(grupo: GrupoOpcoes | null): GrupoOpcoes {
  if (grupo === null) throw grupoOpcoesNaoEncontrado();
  return grupo;
}

/**
 * Criar, editar (com a lista de opções), esgotar opção e excluir os grupos de opções da loja da
 * sessão (RF08). A desvinculação dos produtos ao excluir o grupo entra com os produtos, na B9.
 */
export class GerirGruposOpcoes {
  constructor(private readonly repositorio: RepositorioGruposOpcoes) {}

  async criar(
    tenantId: TenantId,
    entrada: CriarGrupoOpcoesEntrada,
  ): Promise<GrupoOpcoesNoPainel> {
    return noPainel(await this.repositorio.inserir(tenantId, entrada));
  }

  /** A lista `opcoes` substitui a atual; `id` que não é do grupo responde OPCAO_NAO_ENCONTRADA. */
  async atualizar(
    tenantId: TenantId,
    grupoId: string,
    entrada: AtualizarGrupoOpcoesEntrada,
  ): Promise<GrupoOpcoesNoPainel> {
    const atual = existente(await this.repositorio.buscar(tenantId, grupoId));
    conferirOpcoesEnviadas(atual.opcoes, entrada.opcoes);
    return noPainel(
      existente(await this.repositorio.substituir(tenantId, grupoId, entrada)),
    );
  }

  async definirOpcaoEsgotada(
    tenantId: TenantId,
    grupoId: string,
    opcaoId: string,
    { esgotada }: DefinirOpcaoEsgotadaEntrada,
  ): Promise<GrupoOpcoesNoPainel> {
    const alterado = await this.repositorio.definirOpcaoEsgotada(
      tenantId,
      grupoId,
      opcaoId,
      esgotada,
    );
    if (alterado !== null) return noPainel(alterado);
    existente(await this.repositorio.buscar(tenantId, grupoId));
    throw opcaoNaoEncontrada();
  }

  async excluir(tenantId: TenantId, grupoId: string): Promise<void> {
    existente(await this.repositorio.excluir(tenantId, grupoId));
  }
}
