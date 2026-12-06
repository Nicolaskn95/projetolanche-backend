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

/** Token de redefinição inexistente, vencido ou já usado: o mesmo erro nos três casos (RF22). */
export const tokenRedefinicaoInvalido = fabricaErro(
  'TOKEN_REDEFINICAO_INVALIDO',
  'Este link de redefinição de senha é inválido ou expirou. Peça um novo.',
);

/** Troca de senha pelo perfil com a senha atual errada (RF39): sem mais detalhes. */
export const senhaAtualIncorreta = fabricaErro(
  'SENHA_ATUAL_INCORRETA',
  'A senha atual está incorreta.',
);
