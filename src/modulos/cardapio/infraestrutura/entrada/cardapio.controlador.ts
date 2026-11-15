import { Controller } from '@nestjs/common';

import {
  rotaObterCardapioPainel,
  type CardapioPainel,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { ObterCardapioPainel } from '../../aplicacao/casos-de-uso/obter-cardapio-painel.caso-de-uso';

/** Cardápio completo da loja da sessão, para a tela de gestão (RF08). */
@Controller()
export class CardapioControlador {
  constructor(private readonly cardapio: ObterCardapioPainel) {}

  @Rota(rotaObterCardapioPainel)
  obter(@TenantAtual() tenantId: TenantId): Promise<CardapioPainel> {
    return this.cardapio.obter(tenantId);
  }
}
