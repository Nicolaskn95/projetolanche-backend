import { Logger, type LoggerService } from '@nestjs/common';

import { RelogioSistema } from '../tempo/relogio.sistema';
import { registrarErrosDoProcesso } from './erros-do-processo';
import { LoggerJson } from './logger-json';
import { descarregarRegistroErros } from './registrar-erro';

/** Tempo que o encerramento por erro fatal espera o envio ao serviço de erros. */
const LIMITE_DESCARGA_MS = 2000;

/** Liga o log JSON do Nest e os eventos fatais do processo ao ponto único do erro (seção 11.42). */
export function ligarObservabilidade(
  app: { useLogger(logger: LoggerService): void },
  processo: Pick<NodeJS.Process, 'on' | 'exit' | 'env'>,
): void {
  app.useLogger(
    new LoggerJson(
      new RelogioSistema(),
      processo.env['NODE_ENV'] === 'production',
    ),
  );
  registrarErrosDoProcesso(
    processo,
    new Logger('Processo'),
    (codigo) =>
      void descarregarRegistroErros(LIMITE_DESCARGA_MS)
        .catch(() => undefined)
        .finally(() => processo.exit(codigo)),
  );
}
