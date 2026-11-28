import { Controller } from '@nestjs/common';

import {
  rotaListarPlanosAssinatura,
  rotaObterAssinatura,
  type AssinaturaLoja,
  type ListaPlanosDisponiveis,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { ListarPlanosDisponiveis } from '../../aplicacao/casos-de-uso/listar-planos-disponiveis.caso-de-uso';
import { ObterAssinatura } from '../../aplicacao/casos-de-uso/obter-assinatura.caso-de-uso';

/** Rotas de `/api/painel/assinatura` (RF15, RF32). A loja é sempre a do token de acesso. */
@Controller()
export class AssinaturaControlador {
  constructor(
    private readonly obterAssinatura: ObterAssinatura,
    private readonly listarPlanos: ListarPlanosDisponiveis,
  ) {}

  @Rota(rotaObterAssinatura)
  obter(@TenantAtual() tenantId: TenantId): Promise<AssinaturaLoja> {
    return this.obterAssinatura.executar(tenantId);
  }

  @Rota(rotaListarPlanosAssinatura)
  listarPlanosDisponiveis(): Promise<ListaPlanosDisponiveis> {
    return this.listarPlanos.executar();
  }
}
