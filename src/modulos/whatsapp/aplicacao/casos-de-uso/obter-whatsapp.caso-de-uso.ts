import type { ConexaoWhatsapp } from '../../../../contratos';
import { naoAutenticado } from '../../../../compartilhado/autenticacao/erros-acesso';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoWhatsappLoja } from '../../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import { conexaoWhatsappDe } from '../conexao-whatsapp';

/**
 * Situação da conexão do WhatsApp da loja da sessão, lida do banco sem chamar a Evolution API
 * (RF30, seção 11.22).
 */
export class ObterWhatsapp {
  constructor(private readonly conexaoLoja: ConexaoWhatsappLoja) {}

  async executar(tenantId: TenantId): Promise<ConexaoWhatsapp> {
    const gravada = await this.conexaoLoja.obter(tenantId);
    if (gravada === null) throw naoAutenticado();
    return conexaoWhatsappDe(gravada);
  }
}
