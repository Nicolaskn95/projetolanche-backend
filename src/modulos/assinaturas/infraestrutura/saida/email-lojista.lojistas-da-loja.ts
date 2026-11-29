import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { LojistasDaLojaConsulta } from '../../../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import type { EmailLojista } from '../../aplicacao/portas/email-lojista.porta';

/** `EmailLojista` sobre a porta `LojistasDaLoja` do módulo autenticacao (dono da coleção de usuários). */
export class EmailLojistaPorLojistasDaLoja implements EmailLojista {
  constructor(private readonly lojistas: LojistasDaLojaConsulta) {}

  async obter(tenantId: TenantId): Promise<string | null> {
    const [lojista] = await this.lojistas.listarPorLojas([tenantId]);
    return lojista === undefined ? null : lojista.email;
  }
}
