import type { LoggerService } from '@nestjs/common';

import type { Relogio } from '../tempo/relogio.porta';
import {
  type CamposRegistro,
  type MensagemEstruturada,
  type NivelRegistro,
} from './campos-registro';
import { deveEscrever, montarLinha } from './montar-linha';
import { reduzirErro } from './reduzir-erro';

const CONTEXTO_PADRAO = 'Aplicacao';

function separar(mensagem: unknown): {
  mensagem: string;
  campos: CamposRegistro;
} {
  if (typeof mensagem === 'string') return { mensagem, campos: {} };
  if (mensagem instanceof Error) {
    return {
      mensagem: 'Erro registrado.',
      campos: { erro: reduzirErro(mensagem) },
    };
  }
  const { mensagem: texto, ...campos } = mensagem as MensagemEstruturada;
  return { mensagem: texto, campos };
}

/** Logger do Nest que escreve uma linha JSON por evento em stdout (seção 11.42). */
export class LoggerJson implements LoggerService {
  constructor(
    private readonly relogio: Relogio,
    private readonly producao: boolean,
    private readonly escrever: (linha: string) => void = (linha) =>
      process.stdout.write(`${linha}\n`),
  ) {}

  log(mensagem: unknown, ...complementos: unknown[]): void {
    this.registrar('info', mensagem, complementos);
  }

  warn(mensagem: unknown, ...complementos: unknown[]): void {
    this.registrar('aviso', mensagem, complementos);
  }

  error(mensagem: unknown, ...complementos: unknown[]): void {
    this.registrar('erro', mensagem, complementos);
  }

  fatal(mensagem: unknown, ...complementos: unknown[]): void {
    this.registrar('erro', mensagem, complementos);
  }

  debug(mensagem: unknown, ...complementos: unknown[]): void {
    this.registrar('depuracao', mensagem, complementos);
  }

  verbose(mensagem: unknown, ...complementos: unknown[]): void {
    this.registrar('depuracao', mensagem, complementos);
  }

  private registrar(
    nivel: NivelRegistro,
    original: unknown,
    complementos: unknown[],
  ): void {
    if (!deveEscrever(nivel, this.producao)) return;
    const ultimo = complementos.at(-1);
    const contexto = typeof ultimo === 'string' ? ultimo : CONTEXTO_PADRAO;
    const { mensagem, campos } = separar(original);
    this.escrever(
      montarLinha({
        instante: this.relogio.agora(),
        nivel,
        contexto,
        mensagem,
        campos,
      }),
    );
  }
}
