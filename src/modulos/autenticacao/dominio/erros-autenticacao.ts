import { ErroAplicacao } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';

/** O mesmo erro para e-mail inexistente e senha errada: não revela quem é cadastrado. */
export function credenciaisInvalidas(): ErroAplicacao {
  return new ErroAplicacao(
    'CREDENCIAIS_INVALIDAS',
    'E-mail ou senha incorretos.',
  );
}

export const emailJaCadastrado = fabricaErroDeCampo(
  'EMAIL_JA_CADASTRADO',
  'Já existe uma conta com este e-mail.',
  'email',
  'Este e-mail já está cadastrado.',
);
