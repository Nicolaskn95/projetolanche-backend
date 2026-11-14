import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';

/** O mesmo erro para e-mail inexistente e senha errada: não revela quem é cadastrado. */
export const credenciaisInvalidas = fabricaErro(
  'CREDENCIAIS_INVALIDAS',
  'E-mail ou senha incorretos.',
);

/** Cookie de renovação ausente, expirado ou revogado: o front-end leva ao login. */
export const sessaoInvalida = fabricaErro(
  'SESSAO_INVALIDA',
  'Sua sessão terminou. Entre de novo.',
);

export const emailJaCadastrado = fabricaErroDeCampo(
  'EMAIL_JA_CADASTRADO',
  'Já existe uma conta com este e-mail.',
  'email',
  'Este e-mail já está cadastrado.',
);
