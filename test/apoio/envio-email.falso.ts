import type {
  EnvioEmail,
  MensagemEmail,
} from '../../src/compartilhado/email/envio-email.porta';

/** Guarda as mensagens "enviadas"; com `falhar`, recusa o envio como um SMTP fora do ar. */
export class EnvioEmailFalso implements EnvioEmail {
  readonly enviadas: MensagemEmail[] = [];
  falhar = false;

  enviar(mensagem: MensagemEmail): Promise<void> {
    if (this.falhar) return Promise.reject(new Error('SMTP fora do ar'));
    this.enviadas.push(mensagem);
    return Promise.resolve();
  }
}
