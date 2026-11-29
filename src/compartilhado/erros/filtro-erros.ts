import {
  Catch,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

import { converterErro } from './converter-erro';
import { registrarErro } from '../observabilidade/registrar-erro';

/** Filtro global: todo erro vira uma resposta no formato respostaErroSchema. */
@Catch()
export class FiltroErros implements ExceptionFilter {
  private readonly registro = new Logger(FiltroErros.name);

  catch(erro: unknown, host: ArgumentsHost): void {
    const { status, corpo } = converterErro(erro);
    if (corpo.codigo === 'ERRO_INTERNO') {
      registrarErro(this.registro, 'Erro inesperado na requisição.', erro);
    }
    host.switchToHttp().getResponse<Response>().status(status).json(corpo);
  }
}
