import { Logger, type LoggerService } from '@nestjs/common';

import { RelogioSistema } from '../tempo/relogio.sistema';
import { registrarErrosDoProcesso } from './erros-do-processo';
import { LoggerJson } from './logger-json';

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
  registrarErrosDoProcesso(processo, new Logger('Processo'), (codigo) =>
    processo.exit(codigo),
  );
}
