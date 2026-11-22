import type { ConexaoProvedorPix } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoPixLoja } from '../../../lojas/aplicacao/portas/conexao-pix-loja.porta';
import { conexaoProvedorPixDe } from '../conexao-provedor-pix';

/** Situação da conexão da loja da sessão com o provedor PIX (RF29). */
export class ObterProvedorPix {
  constructor(private readonly conexaoLoja: ConexaoPixLoja) {}

  async executar(tenantId: TenantId): Promise<ConexaoProvedorPix> {
    return conexaoProvedorPixDe(await this.conexaoLoja.obter(tenantId));
  }
}
