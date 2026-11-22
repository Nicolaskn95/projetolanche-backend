import type { FilaNotificacoesPix } from '../portas/fila-notificacoes-pix.porta';
import type {
  ProvedorPix,
  RequisicaoNotificacao,
} from '../portas/provedor-pix.porta';

/** `invalida`: assinatura errada ou ausente; `recebida`: enfileirada ou ignorada, nada a repetir. */
export type ResultadoRecebimento = 'invalida' | 'recebida';

/**
 * Webhook do provedor (seção 11.17, "Rota"): confere a assinatura antes de qualquer outra coisa
 * (RNF08), ignora o que não é pagamento e enfileira a notificação de pagamento. O corpo nunca
 * decide nada: o job consulta a situação no provedor.
 */
export class ReceberNotificacaoPix {
  constructor(
    private readonly provedor: Pick<ProvedorPix, 'nome' | 'validarNotificacao'>,
    private readonly fila: FilaNotificacoesPix,
  ) {}

  async executar(
    requisicao: RequisicaoNotificacao,
  ): Promise<ResultadoRecebimento> {
    const notificacao = this.provedor.validarNotificacao(requisicao);
    if (notificacao.tipo === 'invalida') return 'invalida';
    if (notificacao.tipo === 'pagamento') {
      await this.fila.enfileirar({
        provedor: this.provedor.nome,
        idExterno: notificacao.idExterno,
      });
    }
    return 'recebida';
  }
}
