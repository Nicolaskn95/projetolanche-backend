/** E-mail pronto para envio, só em texto: nenhum dado do usuário é interpretado como HTML. */
export interface MensagemEmail {
  readonly para: string;
  readonly assunto: string;
  readonly texto: string;
}

/** Envio de e-mail (RNF20). Quem chama não espera o envio: usa a FilaEmail. */
export interface EnvioEmail {
  enviar(mensagem: MensagemEmail): Promise<void>;
}

export const ENVIO_EMAIL = Symbol('ENVIO_EMAIL');
