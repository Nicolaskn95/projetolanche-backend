import type { Queue } from 'bullmq';

import { FilaNotificacoesPixBullmq } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/fila-notificacoes-pix.bullmq';

describe('FilaNotificacoesPixBullmq (fila webhooks-pix, seção 11.20)', () => {
  const adicionados: { nome: string; dados: unknown }[] = [];
  let adicionar: () => Promise<unknown>;
  let fila: FilaNotificacoesPixBullmq;

  beforeEach(() => {
    adicionados.length = 0;
    adicionar = () => Promise.resolve({});
    fila = new FilaNotificacoesPixBullmq({
      add: (nome: string, dados: unknown) => {
        adicionados.push({ nome, dados });
        return adicionar();
      },
    } as unknown as Queue);
  });

  it('o job notificacao-pagamento com o provedor e o idExterno, e nada mais (RNF13)', async () => {
    await fila.enfileirar({ provedor: 'mercado_pago', idExterno: '555' });

    expect(adicionados).toEqual([
      {
        nome: 'notificacao-pagamento',
        dados: { provedor: 'mercado_pago', idExterno: '555' },
      },
    ]);
  });

  it('Redis fora: lança, para o webhook responder ERRO_INTERNO', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    await expect(
      fila.enfileirar({ provedor: 'mercado_pago', idExterno: '555' }),
    ).rejects.toThrow('Redis fora');
  });

  it('Redis lento: lança depois do tempo limite curto, sem segurar o webhook', async () => {
    jest.useFakeTimers();
    try {
      adicionar = () => new Promise(() => undefined);
      const envio = fila.enfileirar({
        provedor: 'mercado_pago',
        idExterno: '555',
      });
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
