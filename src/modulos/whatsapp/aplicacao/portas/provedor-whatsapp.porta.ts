/**
 * Porta do provedor de WhatsApp (ARQUITETURA.md, seção 11.21; RNF04). Só o adaptador conhece URL,
 * cabeçalho, nome de evento ou formato de resposta da Evolution API. As operações lançam os erros
 * tipados abaixo; nada aqui carrega texto de mensagem, número ou QR Code para log (RNF13).
 */

function erroDoProvedor(nome: string, mensagem: string) {
  return class extends Error {
    constructor() {
      super(mensagem);
      this.name = nome;
    }
  };
}

/** O provedor não respondeu a tempo, falhou na rede, respondeu 5xx ou recusou a chamada. Repetir é seguro. */
export class Indisponivel extends erroDoProvedor(
  'Indisponivel',
  'O provedor de WhatsApp não está disponível.',
) {}

/** O envio foi pedido, mas a resposta não chegou: o texto pode ter saído. Repetir pode duplicar. */
export class EnvioSemConfirmacao extends erroDoProvedor(
  'EnvioSemConfirmacao',
  'O provedor de WhatsApp não confirmou o envio.',
) {}

/** A instância da loja não existe no provedor. */
export class InstanciaInexistente extends erroDoProvedor(
  'InstanciaInexistente',
  'A instância de WhatsApp não existe no provedor.',
) {}

/** O número não tem WhatsApp. */
export class NumeroInvalido extends erroDoProvedor(
  'NumeroInvalido',
  'O número não tem WhatsApp.',
) {}

/** A instância existe, mas o número da loja não está conectado. */
export class InstanciaDesconectada extends erroDoProvedor(
  'InstanciaDesconectada',
  'O WhatsApp da loja não está conectado.',
) {}

export type EstadoConexaoProvedor =
  'aberta' | 'conectando' | 'fechada' | 'inexistente';

export interface ConexaoConsultada {
  readonly estado: EstadoConexaoProvedor;
  /** Só dígitos, com o código do país; `null` se o provedor não informa. */
  readonly numero: string | null;
}

export type ResultadoQrCode =
  | { readonly tipo: 'qr_code'; readonly codigoQr: string | null }
  | { readonly tipo: 'ja_conectada' };

export type NotificacaoWhatsapp =
  | { readonly tipo: 'conexao'; readonly instancia: string }
  | {
      readonly tipo: 'qr_code';
      readonly instancia: string;
      readonly codigoQr: string;
    }
  | { readonly tipo: 'ignorar' };

export interface ProvedorWhatsapp {
  /** Instância já existente conta como sucesso. Erros: `Indisponivel`. */
  criarInstancia(instancia: string): Promise<void>;
  /** Erros: `Indisponivel`, `InstanciaInexistente`. */
  configurarWebhook(instancia: string, url: string): Promise<void>;
  /** Erros: `Indisponivel`, `InstanciaInexistente`. */
  gerarQrCode(instancia: string): Promise<ResultadoQrCode>;
  /** Erros: `Indisponivel`. */
  consultarConexao(instancia: string): Promise<ConexaoConsultada>;
  /**
   * `numero` só com dígitos e `55`; mostra "digitando..." por `digitandoMs` antes do texto. Erros:
   * `Indisponivel`, `EnvioSemConfirmacao`, `NumeroInvalido`, `InstanciaDesconectada`.
   */
  enviarTexto(
    instancia: string,
    numero: string,
    texto: string,
    digitandoMs: number,
  ): Promise<void>;
  /** Nunca lança: o que não é reconhecido vira `ignorar`. */
  interpretarNotificacao(corpo: unknown): NotificacaoWhatsapp;
}

/** Token de injeção da porta. */
export const PROVEDOR_WHATSAPP = Symbol('PROVEDOR_WHATSAPP');
