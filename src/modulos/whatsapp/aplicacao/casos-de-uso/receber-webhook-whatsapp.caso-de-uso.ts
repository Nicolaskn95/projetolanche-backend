import type { ConexaoWhatsappLoja } from '../../../lojas/aplicacao/portas/conexao-whatsapp-loja.porta';
import { hashTokenWebhook } from '../conexao-whatsapp';
import type { FilaConexoesWhatsapp } from '../portas/fila-conexoes-whatsapp.porta';
import type { ProvedorWhatsapp } from '../portas/provedor-whatsapp.porta';

export type ResultadoWebhookWhatsapp = 'token_invalido' | 'recebida';

/**
 * Webhook da Evolution API (RF30, RNF02, RNF08; seção 11.23): confere o hash do token na loja
 * antes de ler o corpo, ignora eventos irrelevantes ou de outra instância e enfileira o trabalho.
 */
export class ReceberWebhookWhatsapp {
  constructor(
    private readonly conexaoLoja: Pick<
      ConexaoWhatsappLoja,
      'buscarPorTokenWebhook'
    >,
    private readonly provedor: Pick<ProvedorWhatsapp, 'interpretarNotificacao'>,
    private readonly fila: FilaConexoesWhatsapp,
  ) {}

  async executar(
    tokenWebhook: string,
    corpo: unknown,
  ): Promise<ResultadoWebhookWhatsapp> {
    const loja = await this.conexaoLoja.buscarPorTokenWebhook(
      hashTokenWebhook(tokenWebhook),
    );
    if (loja === null) return 'token_invalido';
    const notificacao = this.provedor.interpretarNotificacao(corpo);
    if (
      notificacao.tipo === 'ignorar' ||
      notificacao.instancia !== loja.instancia
    ) {
      return 'recebida';
    }
    if (notificacao.tipo === 'conexao') {
      await this.fila.enfileirarAtualizarConexao(loja.tenantId);
    } else {
      await this.fila.enfileirarQrCode(loja.tenantId, notificacao.codigoQr);
    }
    return 'recebida';
  }
}
