import { Controller } from '@nestjs/common';

import {
  rotaAlterarAtivoCupom,
  rotaCriarCupom,
  rotaEditarCupom,
  rotaExcluirCupom,
  rotaListarCupons,
  type AlterarAtivoCupomEntrada,
  type Cupom,
  type ListaCupons,
  type ParametrosCupom,
  type SalvarCupomEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { GerirCupons } from '../../aplicacao/casos-de-uso/gerir-cupons.caso-de-uso';

/**
 * Rotas dos cupons do painel (RF27). A loja é sempre a do token de acesso; cupom de outra loja
 * responde CUPOM_NAO_ENCONTRADO.
 */
@Controller()
export class CuponsControlador {
  constructor(private readonly gerir: GerirCupons) {}

  @Rota(rotaListarCupons)
  listar(@TenantAtual() tenantId: TenantId): Promise<ListaCupons> {
    return this.gerir.listar(tenantId);
  }

  @Rota(rotaCriarCupom)
  criar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaCriarCupom, 'corpo') entrada: SalvarCupomEntrada,
  ): Promise<Cupom> {
    return this.gerir.criar(tenantId, entrada);
  }

  @Rota(rotaEditarCupom)
  editar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaEditarCupom, 'parametros') { cupomId }: ParametrosCupom,
    @Entrada(rotaEditarCupom, 'corpo') dados: SalvarCupomEntrada,
  ): Promise<Cupom> {
    return this.gerir.editar(tenantId, cupomId, dados);
  }

  @Rota(rotaAlterarAtivoCupom)
  alterarAtivo(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAlterarAtivoCupom, 'parametros') { cupomId }: ParametrosCupom,
    @Entrada(rotaAlterarAtivoCupom, 'corpo')
    { ativo }: AlterarAtivoCupomEntrada,
  ): Promise<Cupom> {
    return this.gerir.alterarAtivo(tenantId, cupomId, ativo);
  }

  @Rota(rotaExcluirCupom)
  excluir(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaExcluirCupom, 'parametros') { cupomId }: ParametrosCupom,
  ): Promise<void> {
    return this.gerir.excluir(tenantId, cupomId);
  }
}
