import type { MensagemEmail } from '../../../compartilhado/email/envio-email.porta';
import type { Usuario } from '../dominio/usuario';

/** O que muda de um e-mail com link de uso único (RF14, RF22) para outro. */
export interface ConteudoMensagemComLink {
  readonly assunto: string;
  /** Parágrafo(s) antes do link, depois da saudação. */
  readonly abertura: readonly string[];
  readonly link: string;
  readonly fechamento: string;
}

/** Monta o e-mail de saudação, texto da abertura, link em linha própria e fechamento. */
export function mensagemComLink(
  usuario: Usuario,
  { assunto, abertura, link, fechamento }: ConteudoMensagemComLink,
): MensagemEmail {
  return {
    para: usuario.email,
    assunto,
    texto: [
      `Olá, ${usuario.nome}.`,
      '',
      ...abertura,
      '',
      link,
      '',
      fechamento,
    ].join('\n'),
  };
}
