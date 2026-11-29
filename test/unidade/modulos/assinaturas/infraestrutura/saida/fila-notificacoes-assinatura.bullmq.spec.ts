import type { Queue } from 'bullmq';

import { FilaNotificacoesAssinaturaBullmq } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/fila-notificacoes-assinatura.bullmq';

describe('FilaNotificacoesAssinaturaBullmq (fila webhooks-assinatura, seção 11.41)', () => {
  const adicionados: { nome: string; dados: unknown }[] = [];
  let adicionar: () => Promise<unknown>;
  let fila: FilaNotificacoesAssinaturaBullmq;

  beforeEach(() => {
    adicionados.length = 0;
    adicionar = () => Promise.resolve({});
    fila = new FilaNotificacoesAssinaturaBullmq({
      add: (nome: string, dados: unknown) => {
        adicionados.push({ nome, dados });
        return adicionar();
      },
    } as unknown as Queue);
  });

  it('o job notificacao-assinatura só com o tipo e o idExterno (RNF13)', async () => {
    await fila.enfileirar({
      tipo: 'cobranca',
      idExterno: '7001',
      extra: 'x',
    } as never);

    expect(adicionados).toEqual([
      {
        nome: 'notificacao-assinatura',
        dados: { tipo: 'cobranca', idExterno: '7001' },
      },
    ]);
  });

  it('Redis lento: lança depois do tempo limite curto', async () => {
    jest.useFakeTimers();
    try {
      adicionar = () => new Promise(() => undefined);
      const envio = fila.enfileirar({ tipo: 'assinatura', idExterno: 'p' });
      const resultado = expect(envio).rejects.toThrow(
        'Tempo limite de 1000 ms esgotado.',
      );
      await jest.advanceTimersByTimeAsync(1000);

      await resultado;
    } finally {
      jest.useRealTimers();
    }
  });
});
