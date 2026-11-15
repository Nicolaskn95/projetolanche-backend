import { Controller } from '@nestjs/common';

import {
  rotaAtualizarGrupoOpcoes,
  rotaCriarGrupoOpcoes,
  rotaDefinirOpcaoEsgotada,
  rotaExcluirGrupoOpcoes,
  type AtualizarGrupoOpcoesEntrada,
  type CriarGrupoOpcoesEntrada,
  type DefinirOpcaoEsgotadaEntrada,
  type GrupoOpcoes,
  type ParametrosGrupoOpcoes,
  type ParametrosOpcao,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { GerirGruposOpcoes } from '../../aplicacao/casos-de-uso/gerir-grupos-opcoes.caso-de-uso';

/**
 * Rotas de grupos de opções do cardápio do painel (RF08). A loja é sempre a do token de acesso;
 * grupo ou opção de outra loja respondem GRUPO_OPCOES_NAO_ENCONTRADO e OPCAO_NAO_ENCONTRADA.
 */
@Controller()
export class GruposOpcoesControlador {
  constructor(private readonly gerir: GerirGruposOpcoes) {}

  @Rota(rotaCriarGrupoOpcoes)
  criar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaCriarGrupoOpcoes, 'corpo') entrada: CriarGrupoOpcoesEntrada,
  ): Promise<GrupoOpcoes> {
    return this.gerir.criar(tenantId, entrada);
  }

  @Rota(rotaAtualizarGrupoOpcoes)
  atualizar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarGrupoOpcoes, 'parametros')
    { grupoId }: ParametrosGrupoOpcoes,
    @Entrada(rotaAtualizarGrupoOpcoes, 'corpo')
    entrada: AtualizarGrupoOpcoesEntrada,
  ): Promise<GrupoOpcoes> {
    return this.gerir.atualizar(tenantId, grupoId, entrada);
  }

  @Rota(rotaDefinirOpcaoEsgotada)
  definirOpcaoEsgotada(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaDefinirOpcaoEsgotada, 'parametros')
    { grupoId, opcaoId }: ParametrosOpcao,
    @Entrada(rotaDefinirOpcaoEsgotada, 'corpo')
    entrada: DefinirOpcaoEsgotadaEntrada,
  ): Promise<GrupoOpcoes> {
    return this.gerir.definirOpcaoEsgotada(tenantId, grupoId, opcaoId, entrada);
  }

  @Rota(rotaExcluirGrupoOpcoes)
  excluir(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaExcluirGrupoOpcoes, 'parametros')
    { grupoId }: ParametrosGrupoOpcoes,
  ): Promise<void> {
    return this.gerir.excluir(tenantId, grupoId);
  }
}
