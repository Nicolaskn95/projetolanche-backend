import type { Queue } from 'bullmq';

import {
  OPCOES_JOB_QR_CODE_WHATSAPP,
  OPCOES_PADRAO_JOB,
} from '../../../../../../src/compartilhado/filas/filas';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { FilaConexoesWhatsappBullmq } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/fila-conexoes-whatsapp.bullmq';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');

describe('FilaConexoesWhatsappBullmq (fila conexoes-whatsapp, seções 11.23 e 11.26)', () => {
  const adicionados: { nome: string; dados: unknown; opcoes: unknown }[] = [];
  let adicionar: () => Promise<unknown>;
  let fila: FilaConexoesWhatsappBullmq;

  beforeEach(() => {
    adicionados.length = 0;
    adicionar = () => Promise.resolve({});
    fila = new FilaConexoesWhatsappBullmq({
      add: (nome: string, dados: unknown, opcoes: unknown) => {
        adicionados.push({ nome, dados, opcoes });
        return adicionar();
      },
    } as unknown as Queue);
  });

  it('atualizar-conexao: adiciona com tenantId e 5 tentativas a partir de 10 s', async () => {
    await fila.enfileirarAtualizarConexao(ANA);

    expect(adicionados).toEqual([
      {
        nome: 'atualizar-conexao',
        dados: { tenantId: ANA },
        opcoes: OPCOES_PADRAO_JOB,
      },
    ]);
  });

  it('qr-code: adiciona com 3 tentativas a partir de 1 s e removeOnComplete + removeOnFail', async () => {
    await fila.enfileirarQrCode(ANA, '2@qr-secreto');

    expect(adicionados).toEqual([
      {
        nome: 'qr-code',
        dados: { tenantId: ANA, codigoQr: '2@qr-secreto' },
        opcoes: OPCOES_JOB_QR_CODE_WHATSAPP,
      },
    ]);
  });

  it('Redis fora: lança sem expor codigoQr na mensagem de erro', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    const erro = await fila
      .enfileirarQrCode(ANA, '2@qr-secreto-nao-vazar')
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(Error);
    const { message } = erro as Error;
    expect(message).toContain('Redis fora');
    expect(message).not.toContain('2@qr-secreto-nao-vazar');
  });

  it('Redis lento: lança depois do tempo limite curto, sem segurar o webhook', async () => {
    jest.useFakeTimers();
    try {
      adicionar = () => new Promise(() => undefined);
      const envio = fila.enfileirarAtualizarConexao(ANA);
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
