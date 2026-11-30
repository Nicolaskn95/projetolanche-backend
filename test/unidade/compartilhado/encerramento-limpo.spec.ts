import type { INestApplicationContext } from '@nestjs/common';

import { ligarEncerramentoLimpo } from '../../../src/compartilhado/encerramento-limpo';

describe('ligarEncerramentoLimpo (RNF12)', () => {
  it('escuta SIGTERM e SIGINT e sai com o código 0 em vez de se matar com o sinal', () => {
    const chamadas: unknown[][] = [];
    const app = {
      enableShutdownHooks: (...argumentos: unknown[]) =>
        chamadas.push(argumentos),
    } as unknown as INestApplicationContext;

    ligarEncerramentoLimpo(app);

    expect(chamadas).toEqual([
      [['SIGTERM', 'SIGINT'], { useProcessExit: true }],
    ]);
  });
});
