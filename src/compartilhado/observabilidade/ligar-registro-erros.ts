import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Configuracao } from '../configuracao/configuracao';
import { ligarRegistroErros } from './registrar-erro';
import { criarRegistroErros } from './registro-erros.sentry';

/** Versão do `package.json` (vira o `release` do evento); `undefined` se o arquivo não estiver à mão. */
export function versaoDoPacote(pasta: string): string | undefined {
  try {
    const { version } = JSON.parse(
      readFileSync(join(pasta, 'package.json'), 'utf8'),
    ) as { version?: unknown };
    return typeof version === 'string' ? version : undefined;
  } catch {
    return undefined;
  }
}

/** Liga o GlitchTip a `registrarErro`; sem `REGISTRO_ERROS_DSN` nada é ligado (seção 11.43). */
export function ligarServicoDeErros(
  configuracao: Pick<Configuracao, 'ambiente' | 'registroErrosDsn'>,
  pastaDoPacote: string,
): void {
  ligarRegistroErros(
    criarRegistroErros({
      dsn: configuracao.registroErrosDsn,
      ambiente: configuracao.ambiente,
      release: versaoDoPacote(pastaDoPacote),
    }),
  );
}
