import type {
  CobrancaAssinatura,
  RequisicaoNotificacaoAssinatura,
} from '../portas/cobranca-assinatura.porta';
import type { FilaNotificacoesAssinatura } from '../portas/fila-notificacoes-assinatura.porta';

/**
 * Webhook da assinatura do SaaS (seção 11.36): confere a assinatura digital antes de tudo (RNF08),
 * ignora o que não é assinatura nem cobrança e enfileira o resto. Devolve `false` se inválida.
 */
export class ReceberNotificacaoAssinatura {
  constructor(
    private readonly cobranca: Pick<CobrancaAssinatura, 'validarNotificacao'>,
    private readonly fila: FilaNotificacoesAssinatura,
  ) {}

  async executar(
    requisicao: RequisicaoNotificacaoAssinatura,
  ): Promise<boolean> {
    const notificacao = this.cobranca.validarNotificacao(requisicao);
    if (notificacao.tipo === 'invalida') return false;
    if (notificacao.tipo !== 'ignorar') {
      await this.fila.enfileirar({
        tipo: notificacao.tipo,
        idExterno: notificacao.idExterno,
      });
    }
    return true;
  }
}
