import type { ProvedorPix as NomeProvedorPix } from '../../../../contratos';
import type { CatalogoProvedoresPix } from '../portas/catalogo-provedores-pix.porta';
import type { FilaNotificacoesPix } from '../portas/fila-notificacoes-pix.porta';
import type { RepositorioPagamentos } from '../portas/repositorio-pagamentos.porta';
import {
  ProvedorIndisponivel,
  type NotificacaoValidada,
  type RequisicaoNotificacao,
} from '../portas/provedor-pix.porta';

/** O que o webhook precisa do repositório: saber se o pagamento já existe (S5-15). */
type PagamentosConhecidos = Pick<
  RepositorioPagamentos,
  'buscarPorIdExternoDaNotificacao'
>;

/** `invalida`: assinatura errada ou ausente; `recebida`: enfileirada ou ignorada, nada a repetir. */
export type ResultadoRecebimento = 'invalida' | 'recebida';

/**
 * Webhook do provedor da rota (seção 11.17, "Rota"): confere a assinatura antes de qualquer outra
 * coisa (RNF08), ignora o que não é pagamento e enfileira a notificação de pagamento. O corpo nunca
 * decide nada: o job consulta a situação no provedor. Notificação sem assinatura (`reconsultar`,
 * PagBank, R5-6, S5-15): só enfileira se já existe pagamento com esse `provedor` e `idExterno`; id
 * desconhecido é ignorado, sem job e sem log com o id (RNF02, RNF13). Provedor sem adaptador: nada vale sem a
 * validação dele, então a notificação é `invalida` (seção 12.13, S5-1).
 */
export class ReceberNotificacaoPix {
  private readonly catalogo: CatalogoProvedoresPix;
  private readonly fila: FilaNotificacoesPix;
  private readonly pagamentos: PagamentosConhecidos;

  constructor(
    catalogo: CatalogoProvedoresPix,
    fila: FilaNotificacoesPix,
    pagamentos: PagamentosConhecidos,
  ) {
    this.catalogo = catalogo;
    this.fila = fila;
    this.pagamentos = pagamentos;
  }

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
    if (notificacao.tipo === 'reconsultar') {
      await this.enfileirarSeConhecido(provedor, notificacao.idExterno);
    }
    return 'recebida';
  }

  private async enfileirarSeConhecido(
    provedor: NomeProvedorPix,
    idExterno: string,
  ): Promise<void> {
    const conhecido = await this.pagamentos.buscarPorIdExternoDaNotificacao(
      provedor,
      idExterno,
    );
    if (conhecido !== null) await this.fila.enfileirar({ provedor, idExterno });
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
