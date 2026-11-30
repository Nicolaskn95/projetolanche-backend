import { Logger, type LoggerService } from '@nestjs/common';

import { ligarObservabilidade } from '../../../../src/compartilhado/observabilidade/ligar-observabilidade';

function ligar(ambiente: string) {
  let logger: LoggerService | undefined;
  const ouvintes = new Map<string, (arg: unknown) => void>();
  const saidas: number[] = [];
  const escritas: string[] = [];
  jest
    .spyOn(process.stdout, 'write')
    .mockImplementation((linha: string | Uint8Array) => {
      escritas.push(String(linha));
      return true;
    });
  ligarObservabilidade(
    { useLogger: (l) => (logger = l) },
    {
      env: { NODE_ENV: ambiente },
      on: ((evento: string, f: (arg: unknown) => void) =>
        ouvintes.set(evento, f)) as never,
      exit: ((codigo: number) => saidas.push(codigo)) as never,
    },
  );
  return { logger: logger!, ouvintes, saidas, escritas };
}

describe('ligarObservabilidade', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    Logger.overrideLogger(['error']);
  });

  it('em produção o logger não escreve depuração; fora dela escreve', () => {
    const producao = ligar('production');
    producao.logger.debug?.('a', 'C');
    expect(producao.escritas).toEqual([]);

    const dev = ligar('development');
    dev.logger.debug?.('a', 'C');
    expect(dev.escritas).toHaveLength(1);
  });

  it('exceção não capturada encerra o processo com código 1, depois de descarregar o serviço de erros', async () => {
    const { ouvintes, saidas } = ligar('test');
    Logger.overrideLogger(false);
    ouvintes.get('uncaughtException')?.(new Error('x'));
    await new Promise((ok) => setImmediate(ok));
    expect(saidas).toEqual([1]);
  });
});
