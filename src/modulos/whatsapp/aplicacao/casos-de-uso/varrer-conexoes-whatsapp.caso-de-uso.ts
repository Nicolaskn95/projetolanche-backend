import type { ConexaoWhatsappLoja } from '../../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import type { FilaConexoesWhatsapp } from '../portas/fila-conexoes-whatsapp.porta';

/**
 * Job `varrer-conexoes` (RF30; seção 11.23): lê as lojas `conectado` ou `conectando` e adiciona
 * `atualizar-conexao` para cada uma, protegendo contra webhooks perdidos.
 */
export class VarrerConexoesWhatsapp {
  constructor(
    private readonly conexaoLoja: Pick<
      ConexaoWhatsappLoja,
      'listarParaVarredura'
    >,
    private readonly fila: Pick<
      FilaConexoesWhatsapp,
      'enfileirarAtualizarConexao'
    >,
  ) {}

  async executar(): Promise<number> {
    const lojas = await this.conexaoLoja.listarParaVarredura();
    for (const tenantId of lojas) {
      await this.fila.enfileirarAtualizarConexao(tenantId);
    }
    return lojas.length;
  }
}
