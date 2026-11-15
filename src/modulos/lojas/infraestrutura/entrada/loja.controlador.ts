import { Controller } from '@nestjs/common';

import {
  rotaAtualizarCorPrincipal,
  rotaAtualizarDadosLoja,
  rotaAtualizarHorariosLoja,
  rotaObterLoja,
  type AtualizarCorPrincipalEntrada,
  type AtualizarDadosLojaEntrada,
  type AtualizarHorariosLojaEntrada,
  type LojaPainel,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ConfigurarLoja } from '../../aplicacao/casos-de-uso/configurar-loja.caso-de-uso';

/**
 * Rotas de `/api/painel/loja` (RF23, RF12). A loja é sempre a do token de acesso: nenhuma rota
 * recebe identificador de loja (ARQUITETURA.md, seção 5.3).
 */
@Controller()
export class LojaControlador {
  constructor(private readonly configurarLoja: ConfigurarLoja) {}

  @Rota(rotaObterLoja)
  obter(@TenantAtual() tenantId: TenantId): Promise<LojaPainel> {
    return this.configurarLoja.obter(tenantId);
  }

  @Rota(rotaAtualizarDadosLoja)
  atualizarDados(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarDadosLoja, 'corpo')
    entrada: AtualizarDadosLojaEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }

  @Rota(rotaAtualizarHorariosLoja)
  atualizarHorarios(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarHorariosLoja, 'corpo')
    entrada: AtualizarHorariosLojaEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizarHorarios(tenantId, entrada);
  }

  @Rota(rotaAtualizarCorPrincipal)
  atualizarCorPrincipal(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarCorPrincipal, 'corpo')
    entrada: AtualizarCorPrincipalEntrada,
  ): Promise<LojaPainel> {
    return this.configurarLoja.atualizar(tenantId, entrada);
  }
}
