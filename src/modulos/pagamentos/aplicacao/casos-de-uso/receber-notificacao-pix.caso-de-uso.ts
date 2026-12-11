import type { ProvedorPix as NomeProvedorPix } from '../../../../contratos';
import type { CatalogoProvedoresPix } from '../portas/catalogo-provedores-pix.porta';
import type { FilaNotificacoesPix } from '../portas/fila-notificacoes-pix.porta';
import {
  ProvedorIndisponivel,
  type NotificacaoValidada,
  type RequisicaoNotificacao,
} from '../portas/provedor-pix.porta';

/** `invalida`: assinatura errada ou ausente; `recebida`: enfileirada ou ignorada, nada a repetir. */
export type ResultadoRecebimento = 'invalida' | 'recebida';

/**
 * Webhook do provedor da rota (seção 11.17, "Rota"): confere a assinatura antes de qualquer outra
 * coisa (RNF08), ignora o que não é pagamento e enfileira a notificação de pagamento. O corpo nunca
 * decide nada: o job consulta a situação no provedor. Provedor sem adaptador: nada vale sem a
 * validação dele, então a notificação é `invalida` (seção 12.13, S5-1).
 */
export class ReceberNotificacaoPix {
  constructor(
    private readonly catalogo: CatalogoProvedoresPix,
    private readonly fila: FilaNotificacoesPix,
  ) {}

  async executar(
    provedor: NomeProvedorPix,
    requisicao: RequisicaoNotificacao,
  ): Promise<ResultadoRecebimento> {
    const notificacao = await this.validar(provedor, requisicao);
    if (notificacao.tipo === 'invalida') return 'invalida';
    if (notificacao.tipo === 'pagamento') {
      await this.fila.enfileirar({
        provedor,
        idExterno: notificacao.idExterno,
      });
    }
    return 'recebida';
  }

  private async validar(
    provedor: NomeProvedorPix,
    requisicao: RequisicaoNotificacao,
  ): Promise<NotificacaoValidada> {
    try {
      return await this.catalogo.obter(provedor).validarNotificacao(requisicao);
    } catch (erro) {
      if (erro instanceof ProvedorIndisponivel) return { tipo: 'invalida' };
      throw erro;
    }
  }
}
