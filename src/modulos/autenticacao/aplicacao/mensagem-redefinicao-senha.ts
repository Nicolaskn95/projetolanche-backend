import type { MensagemEmail } from '../../../compartilhado/email/envio-email.porta';
import type { Usuario } from '../dominio/usuario';
import { mensagemComLink } from './mensagem-com-link';

/** Caminho da tela de redefinição no front-end (RF22). */
const CAMINHO_REDEFINICAO = '/painel/redefinir-senha';

/** Link do e-mail: URL_FRONTEND + "/painel/redefinir-senha?token=" + token (ARQUITETURA.md, 5.2). */
export function linkRedefinicaoSenha(
  urlFrontend: string,
  token: string,
): string {
  return `${urlFrontend}${CAMINHO_REDEFINICAO}?token=${token}`;
}

export function mensagemRedefinicaoSenha(
  usuario: Usuario,
  link: string,
): MensagemEmail {
  return mensagemComLink(usuario, {
    assunto: 'Redefinição de senha',
    abertura: [
      'Recebemos um pedido para redefinir a senha da sua conta.',
      'Para criar uma senha nova, abra o link abaixo. Ele vale por 1 hora e só pode ser usado uma vez.',
    ],
    link,
    fechamento:
      'Se você não pediu a redefinição, ignore este e-mail: a sua senha continua a mesma.',
  });
}
