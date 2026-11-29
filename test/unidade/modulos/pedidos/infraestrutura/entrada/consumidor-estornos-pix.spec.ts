import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type {
  EstornarPagamentoPix,
  ResultadoEstornoPix,
} from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/estornar-pagamento-pix.caso-de-uso';
import {
  ConsumidorEstornosPix,
  type DadosEstorno,
} from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-estornos-pix';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const DADOS: DadosEstorno = { tenantId: ANA, pagamentoId: 'pag-1' };
const FALHOU: ResultadoEstornoPix = {
  tipo: 'falhou',
  tenantId: ANA,
  numeroPedido: 12,
};

describe('ConsumidorEstornosPix (fila estornos-pix, seção 11.19)', () => {
  let registro: RegistroFalso;
  let estornados: [string, string][];
  let falhas: [string, string][];
  let resultado: () => Promise<ResultadoEstornoPix>;
  let fechados: number;
  let consumidor: ConsumidorEstornosPix;

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    estornados = [];
    falhas = [];
    fechados = 0;
    resultado = () => Promise.resolve({ tipo: 'estornado' });
    consumidor = new ConsumidorEstornosPix({
      executar: (tenantId: string, pagamentoId: string) => {
        estornados.push([tenantId, pagamentoId]);
        return resultado();
      },
      registrarFalha: (tenantId: string, pagamentoId: string) => {
        falhas.push([tenantId, pagamentoId]);
        return resultado();
      },
    } as unknown as EstornarPagamentoPix);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  const processar = () =>
    consumidor.process({ data: DADOS } as Job<DadosEstorno>);
  const falhar = (tentativas: number, permitidas?: number) =>
    consumidor.aoFalhar(
      {
        data: DADOS,
        queueName: 'estornos-pix',
        name: 'estornar-pagamento',
        attemptsMade: tentativas,
        opts: { attempts: permitidas },
      } as Job<DadosEstorno>,
      new Error('provedor fora'),
    );

  it('chama o caso de uso com a loja e o pagamento do job, sem registrar nada no sucesso', async () => {
    await processar();

    expect(estornados).toEqual([[ANA, 'pag-1']]);
    expect(registro.erros).toEqual([]);
  });

  it('RNF13: credenciais recusadas ou loja sem conexão: log de erro com a loja e o número do pedido, sem repetir', async () => {
    resultado = () => Promise.resolve(FALHOU);

    await processar();

    expect(registro.erros).toEqual([
      expect.stringContaining('Estorno do PIX não realizado'),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('RNF02: a falha do caso de uso chega ao BullMQ, para o job ser repetido', async () => {
    resultado = () => Promise.reject(new Error('provedor fora'));

    await expect(processar()).rejects.toThrow('provedor fora');
  });

  describe('evento de falha do BullMQ', () => {
    it('antes da última tentativa: nada é marcado', async () => {
      await falhar(5, 6);

      expect(falhas).toEqual([]);
    });

    it('na 6ª e última tentativa: estorno_falhou e log de erro com a loja e o número do pedido', async () => {
      resultado = () => Promise.resolve(FALHOU);

      await falhar(6, 6);

      expect(falhas).toEqual([[ANA, 'pag-1']]);
      expect(registro.erros).toEqual([
        expect.stringContaining(
          'Estorno do PIX falhou em todas as tentativas.',
        ),
        expect.stringContaining('Estorno do PIX não realizado'),
      ]);
      expect(registro.erros[1]).toContain(
        `"tenantId":"${ANA}","numeroPedido":12`,
      );
    });

    it('sem número de tentativas nas opções, a primeira falha já é a última', async () => {
      resultado = () => Promise.resolve({ tipo: 'sem_efeito' });

      await falhar(1);

      expect(falhas).toEqual([[ANA, 'pag-1']]);
      expect(registro.erros).toHaveLength(1);
      expect(registro.erros[0]).toContain(
        '"fila":"estornos-pix","job":"estornar-pagamento"',
      );
    });

    it('sem número de tentativas nas opções, antes de qualquer tentativa contada, nada é marcado', async () => {
      await falhar(0);

      expect(falhas).toEqual([]);
    });

    it('com 0 tentativas permitidas, a falha já é a última', async () => {
      resultado = () => Promise.resolve({ tipo: 'sem_efeito' });

      await falhar(0, 0);

      expect(falhas).toEqual([[ANA, 'pag-1']]);
    });

    it('job ausente: nada acontece', async () => {
      await consumidor.aoFalhar(undefined, new Error('x'));

      expect(falhas).toEqual([]);
    });

    it('falha ao marcar não derruba o worker: vira log de erro', async () => {
      resultado = () => Promise.reject(new Error('banco fora'));

      await falhar(6, 6);

      expect(registro.erros).toEqual([
        expect.stringContaining(
          'Estorno do PIX falhou em todas as tentativas.',
        ),
        expect.stringContaining('Falha ao marcar o estorno'),
      ]);
    });
  });

  it('ao desligar, fecha o worker da fila', async () => {
    Object.defineProperty(consumidor, 'worker', {
      value: {
        waitUntilReady: () => Promise.resolve(),
        close: () => {
          fechados += 1;
          return Promise.resolve();
        },
      },
    });
    consumidor.onApplicationBootstrap();

    await consumidor.beforeApplicationShutdown();

    expect(fechados).toBe(1);
  });
});
