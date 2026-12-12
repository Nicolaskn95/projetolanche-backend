import type { ProvedorPix as NomeProvedorPix } from '../../../../contratos';
import type { PagamentoConsultado } from '../../dominio/pagamento-pix';

/** Credenciais OAuth da conta do lojista no provedor (RF29). Em texto puro só na memória (RNF08). */
export interface CredenciaisProvedor {
  readonly idConta: string;
  readonly tokenAcesso: string;
  readonly tokenRenovacao: string;
  /** Validade do token de acesso. */
  readonly expiraEm: Date;
}

/** Credenciais renovadas: a conta é a mesma. */
export type CredenciaisRenovadas = Omit<CredenciaisProvedor, 'idConta'>;

export interface NovaCobranca {
  /** Centavos inteiros (reais só dentro do adaptador). */
  readonly valor: number;
  readonly descricao: string;
  /** Referência externa: a chave de idempotência do pedido. */
  readonly referencia: string;
  /** Repetir a mesma chave devolve a mesma cobrança (RNF10). */
  readonly chaveIdempotencia: string;
  /** O fim da validade do pedido; o adaptador soma a margem do provedor (seção 11.16). */
  readonly expiraEm: Date;
  /**
   * CPF do pagador, só se o provedor o exige (`exigeCpfPagador`); `null` nos demais. Só em trânsito
   * (R5-5, S5-11): nunca vai a log, fila, banco, evento, resposta nem chave de idempotência.
   */
  readonly cpfPagador: string | null;
  /** Nome do cliente (RF04); só o PagBank o envia (R5-8). Nunca em log nem erro. */
  readonly nomePagador: string;
}

export interface Cobranca {
  readonly idExterno: string;
  readonly copiaECola: string;
}

export type {
  PagamentoConsultado,
  SituacaoNoProvedor,
} from '../../dominio/pagamento-pix';

/** Cabeçalhos e query string crus da requisição do webhook (RNF08). */
export interface RequisicaoNotificacao {
  readonly cabecalhos: Readonly<Record<string, string | string[] | undefined>>;
  readonly consulta: Readonly<Record<string, unknown>>;
  /** Os bytes exatos do corpo, para a assinatura que o cobre (seção 11.17); nunca vão para o log (RNF13). */
  readonly corpoBruto: Uint8Array;
}

export type NotificacaoValidada =
  | { readonly tipo: 'pagamento'; readonly idExterno: string }
  /**
   * Notificação sem assinatura (PagBank, R5-6): o id só aponta o pedido; quem confirma é a consulta à
   * API do provedor, feita pelo job.
   */
  | { readonly tipo: 'reconsultar'; readonly idExterno: string }
  | { readonly tipo: 'ignorar' }
  | { readonly tipo: 'invalida' };

/** Erro tipado do provedor: o nome é o da classe, para o log e para `instanceof`. */
function erroDoProvedor(nome: string, mensagem: string) {
  return class extends Error {
    constructor() {
      super(mensagem);
      this.name = nome;
    }
  };
}

/** O provedor não respondeu a tempo, falhou na rede ou respondeu 5xx. Repetir é seguro. */
export class ProvedorIndisponivel extends erroDoProvedor(
  'ProvedorIndisponivel',
  'O provedor PIX não está disponível.',
) {}

/** O provedor recusou o token da loja (401 ou 403): revogado ou renovação sem efeito. */
export class CredenciaisRecusadas extends erroDoProvedor(
  'CredenciaisRecusadas',
  'O provedor PIX recusou as credenciais da loja.',
) {}

/** O provedor recusou o código de autorização do OAuth. */
export class CodigoRecusado extends erroDoProvedor(
  'CodigoRecusado',
  'O provedor PIX recusou o código de autorização.',
) {}

/** O provedor recusou o estorno. */
export class EstornoRecusado extends erroDoProvedor(
  'EstornoRecusado',
  'O provedor PIX recusou o estorno.',
) {}

/**
 * Porta do provedor PIX (ARQUITETURA.md, seção 11.14; requisito novo do dono, seção 12.5). Só o
 * adaptador conhece URL, cabeçalho, campo ou status de um provedor. As operações que falam com o
 * provedor lançam os erros tipados acima.
 */
export interface ProvedorPix {
  readonly nome: NomeProvedorPix;
  /** O provedor pede o CPF do pagador na cobrança (RF04, R5-5): o checkout o coleta. */
  readonly exigeCpfPagador: boolean;
  montarUrlAutorizacao(estado: string, urlRetorno: string): string;
  trocarCodigo(
    codigo: string,
    urlRetorno: string,
  ): Promise<CredenciaisProvedor>;
  renovarCredenciais(tokenRenovacao: string): Promise<CredenciaisRenovadas>;
  criarCobranca(tokenAcesso: string, cobranca: NovaCobranca): Promise<Cobranca>;
  consultarPagamento(
    tokenAcesso: string,
    idExterno: string,
  ): Promise<PagamentoConsultado>;
  /** Estorno integral; pagamento já estornado conta como sucesso. */
  estornar(
    tokenAcesso: string,
    idExterno: string,
    chaveIdempotencia: string,
  ): Promise<void>;
  validarNotificacao(
    requisicao: RequisicaoNotificacao,
  ): Promise<NotificacaoValidada>;
}
