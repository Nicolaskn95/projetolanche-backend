import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioGruposOpcoes } from '../../src/modulos/cardapio/aplicacao/portas/repositorio-grupos-opcoes.porta';
import type {
  DadosGrupoOpcoes,
  GrupoOpcoes,
} from '../../src/modulos/cardapio/dominio/grupo-opcoes';
import { proximoId } from './ids';

interface Registro {
  readonly tenantId: TenantId;
  grupo: GrupoOpcoes;
}

function comIds(dados: DadosGrupoOpcoes): Omit<GrupoOpcoes, 'id'> {
  return {
    ...dados,
    opcoes: dados.opcoes.map(({ id, ...opcao }) => ({
      ...opcao,
      id: id ?? proximoId(),
    })),
  };
}

/** Repositório de grupos de opções em memória. Guarda na ordem de inserção, como o MongoDB sem `sort`. */
export class RepositorioGruposOpcoesMemoria implements RepositorioGruposOpcoes {
  registros: Registro[] = [];

  listar(tenantId: TenantId): Promise<GrupoOpcoes[]> {
    return Promise.resolve(this.daLoja(tenantId).map((r) => r.grupo));
  }

  listarPorIds(
    tenantId: TenantId,
    ids: readonly string[],
  ): Promise<GrupoOpcoes[]> {
    return Promise.resolve(
      this.daLoja(tenantId)
        .map((r) => r.grupo)
        .filter(({ id }) => ids.includes(id)),
    );
  }

  buscar(tenantId: TenantId, grupoId: string): Promise<GrupoOpcoes | null> {
    return Promise.resolve(this.registro(tenantId, grupoId)?.grupo ?? null);
  }

  inserir(tenantId: TenantId, dados: DadosGrupoOpcoes): Promise<GrupoOpcoes> {
    const grupo = { ...comIds(dados), id: proximoId() };
    this.registros.push({ tenantId, grupo });
    return Promise.resolve(grupo);
  }

  substituir(
    tenantId: TenantId,
    grupoId: string,
    dados: DadosGrupoOpcoes,
  ): Promise<GrupoOpcoes | null> {
    return Promise.resolve(
      this.alterar(tenantId, grupoId, () => comIds(dados)),
    );
  }

  definirOpcaoEsgotada(
    tenantId: TenantId,
    grupoId: string,
    opcaoId: string,
    esgotada: boolean,
  ): Promise<GrupoOpcoes | null> {
    const grupo = this.registro(tenantId, grupoId)?.grupo;
    if (!grupo?.opcoes.some(({ id }) => id === opcaoId)) {
      return Promise.resolve(null);
    }
    return Promise.resolve(
      this.alterar(tenantId, grupoId, ({ opcoes }) => ({
        opcoes: opcoes.map((opcao) =>
          opcao.id === opcaoId ? { ...opcao, esgotada } : opcao,
        ),
      })),
    );
  }

  excluir(tenantId: TenantId, grupoId: string): Promise<GrupoOpcoes | null> {
    const registro = this.registro(tenantId, grupoId);
    this.registros = this.registros.filter((r) => r !== registro);
    return Promise.resolve(registro?.grupo ?? null);
  }

  private alterar(
    tenantId: TenantId,
    grupoId: string,
    alteracoes: (grupo: GrupoOpcoes) => Partial<GrupoOpcoes>,
  ): GrupoOpcoes | null {
    const registro = this.registro(tenantId, grupoId);
    if (registro === undefined) return null;
    registro.grupo = { ...registro.grupo, ...alteracoes(registro.grupo) };
    return registro.grupo;
  }

  private daLoja(tenantId: TenantId): Registro[] {
    return this.registros.filter((r) => r.tenantId === tenantId);
  }

  private registro(tenantId: TenantId, grupoId: string) {
    return this.daLoja(tenantId).find((r) => r.grupo.id === grupoId);
  }
}
