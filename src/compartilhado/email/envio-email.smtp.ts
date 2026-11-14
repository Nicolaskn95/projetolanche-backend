import type { OnApplicationShutdown } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

import type { ConfiguracaoSmtp } from '../configuracao/configuracao';
import type { EnvioEmail, MensagemEmail } from './envio-email.porta';

/** Opções do nodemailer a partir da configuração; sem credenciais, conecta sem autenticação. */
export function opcoesTransporteSmtp(
  smtp: ConfiguracaoSmtp,
): SMTPTransport.Options {
  const opcoes = { host: smtp.host, port: smtp.porta, secure: smtp.seguro };
  if (smtp.credenciais === null) return opcoes;
  return {
    ...opcoes,
    auth: { user: smtp.credenciais.usuario, pass: smtp.credenciais.senha },
  };
}

/** Envia por SMTP (Mailpit no ambiente local). Falha de envio lança, para o job tentar de novo. */
export class EnvioEmailSmtp implements EnvioEmail, OnApplicationShutdown {
  private readonly transporte: Transporter;

  constructor(
    smtp: ConfiguracaoSmtp,
    private readonly remetente: string,
  ) {
    this.transporte = createTransport(opcoesTransporteSmtp(smtp));
  }

  async enviar(mensagem: MensagemEmail): Promise<void> {
    await this.transporte.sendMail({
      from: this.remetente,
      to: mensagem.para,
      subject: mensagem.assunto,
      text: mensagem.texto,
    });
  }

  onApplicationShutdown(): void {
    this.transporte.close();
  }
}
