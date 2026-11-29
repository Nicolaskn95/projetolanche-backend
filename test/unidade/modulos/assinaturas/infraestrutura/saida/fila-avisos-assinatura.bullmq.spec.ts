import type { Queue } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { FilaAvisosAssinaturaBullmq } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/fila-avisos-assinatura.bullmq';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const VENCIMENTO = new Date('2026-12-10T18:30:00.000Z');
const BLOQUEIO = new Date('2026-12-13T18:30:00.000Z');

describe('FilaAvisosAssinaturaBullmq (job aviso-assinatura, seção 11.41)', () => {
  const adicionados: { nome: string; dados: unknown; opcoes: unknown }[] = [];
  let adicionar: () => Promise<unknown>;
  let fila: FilaAvisosAssinaturaBullmq;

  beforeEach(() => {
    adicionados.length = 0;
    adicionar = () => Promise.resolve({});
    fila = new FilaAvisosAssinaturaBullmq({
      add: (nome: string, dados: unknown, opcoes: unknown) => {
        adicionados.push({ nome, dados, opcoes });
        return adicionar();
      },
    } as unknown as Queue);
  });

  it('só o tenantId, o tipo e as datas, com o jobId da loja e do vencimento (RNF10, RNF13)', async () => {
    await fila.enfileirar(ANA, {
      tipo: 'teste_vencido',
      vencimentoEm: VENCIMENTO,
      bloqueioEm: BLOQUEIO,
    });

    expect(adicionados).toEqual([
      {
        nome: 'aviso-assinatura',
        dados: {
          tenantId: ANA,
          tipo: 'teste_vencido',
          vencimentoEm: '2026-12-10T18:30:00.000Z',
          bloqueioEm: '2026-12-13T18:30:00.000Z',
        },
        opcoes: {
          jobId: `aviso-assinatura-${ANA}-${VENCIMENTO.getTime()}`,
        },
      },
    ]);
  });

  it('Redis lento: lança depois do tempo limite curto', async () => {
    jest.useFakeTimers();
    try {
      adicionar = () => new Promise(() => undefined);
      const envio = fila.enfileirar(ANA, {
        tipo: 'mensalidade_nao_paga',
        vencimentoEm: VENCIMENTO,
        bloqueioEm: BLOQUEIO,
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
