import {
  comCampos,
  type CamposRegistro,
  type MensagemEstruturada,
} from './campos-registro';
import { montarEventoErro } from './montar-evento-erro';
import { reduzirErro } from './reduzir-erro';
import type { RegistroErros } from './registro-erros';

/** Serviço de erros ligado na subida (B56); `null` = desligado, só o log. */
let registroErros: RegistroErros | null = null;

export function ligarRegistroErros(registro: RegistroErros | null): void {
  registroErros = registro;
}

/** Espera os eventos já enviados ao serviço de erros, até o limite (antes de encerrar o processo). */
export async function descarregarRegistroErros(
  limiteMs: number,
): Promise<void> {
  await registroErros?.descarregar(limiteMs);
}

/** Ponto único do erro inesperado: filtro global, processo e workers passam por aqui. */
export function registrarErro(
  registro: { error(mensagem: MensagemEstruturada): void },
  mensagem: string,
  erro: unknown,
  campos: CamposRegistro = {},
): void {
  const reduzido = reduzirErro(erro);
  registro.error(comCampos(mensagem, { ...campos, erro: reduzido }));
  registroErros?.registrar(montarEventoErro(mensagem, reduzido, campos));
}
