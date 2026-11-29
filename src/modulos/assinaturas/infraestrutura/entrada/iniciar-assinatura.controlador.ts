import { Controller } from '@nestjs/common';

import {
  rotaIniciarAssinatura,
  type IniciarAssinaturaEntrada,
  type InicioAssinatura,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { IniciarAssinatura } from '../../aplicacao/casos-de-uso/iniciar-assinatura.caso-de-uso';

/** `POST /api/painel/assinatura` (RF32). A loja é sempre a do token de acesso, nunca do corpo. */
@Controller()
export class IniciarAssinaturaControlador {
  constructor(private readonly iniciarAssinatura: IniciarAssinatura) {}

  @Rota(rotaIniciarAssinatura)
  iniciar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaIniciarAssinatura, 'corpo')
    { planoId }: IniciarAssinaturaEntrada,
  ): Promise<InicioAssinatura> {
    return this.iniciarAssinatura.executar(tenantId, planoId);
  }
}
