import { spawn } from 'node:child_process';

import { Queue } from 'bullmq';

const FILA = 'teste-encerramento';

function esperarSaida(
  filho: ReturnType<typeof spawn>,
  texto: string,
): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    const limite = setTimeout(
      () => rejeitar(new Error(`Não apareceu "${texto}".`)),
      15000,
    );
    filho.stdout?.on('data', (dados: Buffer) => {
      if (dados.toString().includes(texto)) {
        clearTimeout(limite);
        resolver();
      }
    });
  });
}

describe('encerramento por SIGTERM (RNF12)', () => {
  const fila = new Queue(FILA, { connection: { url: process.env.REDIS_URL } });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await fila.close();
  });

  it('com um job em andamento, o job termina e o processo sai com código 0', async () => {
    await fila.obliterate({ force: true });
    const filho = spawn(
      process.execPath,
      [
        'node_modules/ts-node/dist/bin.js',
        '--transpile-only',
        'test/integracao/apoio/processo-com-job-lento.ts',
      ],
      { env: process.env, stdio: ['ignore', 'pipe', 'inherit'] },
    );
    const saiu = new Promise<number | null>((resolver) =>
      filho.on('exit', (codigo) => resolver(codigo)),
    );
    await esperarSaida(filho, 'pronto');
    const job = await fila.add('lento', {});
    await esperarSaida(filho, 'job-ativo');

    filho.kill('SIGTERM');

    expect(await saiu).toBe(0);
    expect(await job.getState()).toBe('completed');
  });
});
