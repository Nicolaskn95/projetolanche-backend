import {
  comCampos,
  type CamposRegistro,
  type MensagemEstruturada,
} from './campos-registro';
import { reduzirErro } from './reduzir-erro';

/** Ponto único do erro inesperado: filtro global, processo e workers passam por aqui. */
export function registrarErro(
  registro: { error(mensagem: MensagemEstruturada): void },
  mensagem: string,
  erro: unknown,
  campos: CamposRegistro = {},
): void {
  registro.error(comCampos(mensagem, { ...campos, erro: reduzirErro(erro) }));
}
