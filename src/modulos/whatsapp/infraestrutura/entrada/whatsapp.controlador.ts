import { Controller } from '@nestjs/common';

import {
  rotaIniciarConexaoWhatsapp,
  rotaObterWhatsapp,
  type ConexaoWhatsapp,
  type InicioConexaoWhatsapp,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { IniciarConexaoWhatsapp } from '../../aplicacao/casos-de-uso/iniciar-conexao-whatsapp.caso-de-uso';
import { ObterWhatsapp } from '../../aplicacao/casos-de-uso/obter-whatsapp.caso-de-uso';

/**
 * Rotas de `/api/painel/whatsapp` (RF30). A loja é sempre a do token de acesso: nenhuma rota
 * recebe identificador de loja (RNF08). `rotaIniciarConexaoWhatsapp` não recebe corpo (E4-2).
 */
@Controller()
export class WhatsappControlador {
  constructor(
    private readonly obterWhatsapp: ObterWhatsapp,
    private readonly iniciarConexao: IniciarConexaoWhatsapp,
  ) {}

  @Rota(rotaObterWhatsapp)
  obter(@TenantAtual() tenantId: TenantId): Promise<ConexaoWhatsapp> {
    return this.obterWhatsapp.executar(tenantId);
  }

  @Rota(rotaIniciarConexaoWhatsapp)
  iniciar(@TenantAtual() tenantId: TenantId): Promise<InicioConexaoWhatsapp> {
    return this.iniciarConexao.executar(tenantId);
  }
}
