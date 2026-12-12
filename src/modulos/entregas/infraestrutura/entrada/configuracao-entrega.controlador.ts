import { Controller } from '@nestjs/common';

import {
  rotaDefinirModoEntrega,
  rotaObterConfiguracaoEntrega,
  rotaSalvarFaixasDistancia,
  type ConfiguracaoEntrega,
  type DefinirModoEntregaEntrada,
  type SalvarFaixasDistanciaEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ConfigurarEntrega } from '../../aplicacao/casos-de-uso/configurar-entrega.caso-de-uso';

/** Modo de entrega, faixas de distância e raio do painel (RF11); a loja é sempre a da sessão. */
@Controller()
export class ConfiguracaoEntregaControlador {
  constructor(private readonly configurar: ConfigurarEntrega) {}

  @Rota(rotaObterConfiguracaoEntrega)
  obter(@TenantAtual() tenantId: TenantId): Promise<ConfiguracaoEntrega> {
    return this.configurar.obter(tenantId);
  }

  @Rota(rotaSalvarFaixasDistancia)
  salvarFaixas(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaSalvarFaixasDistancia, 'corpo')
    { faixas }: SalvarFaixasDistanciaEntrada,
  ): Promise<ConfiguracaoEntrega> {
    return this.configurar.salvarFaixas(tenantId, faixas);
  }

  @Rota(rotaDefinirModoEntrega)
  definirModo(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaDefinirModoEntrega, 'corpo')
    { modoEntrega }: DefinirModoEntregaEntrada,
  ): Promise<ConfiguracaoEntrega> {
    return this.configurar.definirModo(tenantId, modoEntrega);
  }
}
