import { DIAS_TESTE_GRATIS } from '../../../contratos';
import type { MensagemEmail } from '../../../compartilhado/email/envio-email.porta';
import type { Usuario } from '../dominio/usuario';

/** E-mail "Sua conta foi criada" (RF14, E6-9 (a)): o link de definir a senha vale 1 hora (RF22). */
export function mensagemContaCriada(
  usuario: Usuario,
  nomeLoja: string,
  link: string,
): MensagemEmail {
  return {
    para: usuario.email,
    assunto: 'Sua conta foi criada',
    texto: [
      `Olá, ${usuario.nome}.`,
      '',
      `A loja ${nomeLoja} foi criada na plataforma, com ${DIAS_TESTE_GRATIS} dias de teste grátis.`,
      'Defina a sua senha no link abaixo. Ele vale por 1 hora e só pode ser usado uma vez.',
      '',
      link,
      '',
      'Se o link vencer, use "Esqueci a senha" na tela de entrar.',
    ].join('\n'),
  };
}
