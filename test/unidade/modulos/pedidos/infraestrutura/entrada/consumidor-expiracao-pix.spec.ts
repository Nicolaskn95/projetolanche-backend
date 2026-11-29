import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type {
  ExpirarPagamentoPix,
  ResultadoExpiracao,
} from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/expirar-pagamento-pix.caso-de-uso';
import type { VarrerPagamentosPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pagamentos-pix.caso-de-uso';
import {
  ConsumidorExpiracaoPix,
  type DadosExpiracao,
} from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-expiracao-pix';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const DADOS: DadosExpiracao = { tenantId: ANA, pagamentoId: 'pag-1' };

describe('ConsumidorExpiracaoPix (fila expiracao-pix, seção 11.20)', () => {
  let registro: RegistroFalso;
  let expiradas: [string, string][];
  let varreduras: number;
  let resultado: () => Promise<ResultadoExpiracao>;
  let agendas: { id: string; repeticao: unknown; modelo: unknown }[];
  let agendar: () => Promise<unknown>;
  let fechados: number;
  let consumidor: ConsumidorExpiracaoPix;

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    expiradas = [];
    varreduras = 0;
    agendas = [];
    resultado = () => Promise.resolve({ tipo: 'sem_efeito' });
    agendar = () => Promise.resolve({});
    fechados = 0;
    consumidor = new ConsumidorExpiracaoPix(
      {
        executar: (tenantId: string, pagamentoId: string) => {
          expiradas.push([tenantId, pagamentoId]);
          return resultado();
        },
      } as unknown as ExpirarPagamentoPix,
      {
        executar: () => {
          varreduras += 1;
          return Promise.resolve({ expiracoes: 0, estornos: 0 });
        },
      } as unknown as VarrerPagamentosPix,
      {
        upsertJobScheduler: (
          id: string,
          repeticao: unknown,
          modelo: unknown,
        ) => {
          agendas.push({ id, repeticao, modelo });
          return agendar();
        },
      } as unknown as Queue,
    );
  });

  /** O worker do BullMQ só existe com o BullModule; o teste põe um no lugar dele. */
  function iniciar(): void {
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
  }

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  const processar = (nome: string, data?: DadosExpiracao) =>
    consumidor.process({ name: nome, data } as Job<DadosExpiracao | undefined>);

  it('expirar-pagamento: chama o caso de uso com a loja e o pagamento do job', async () => {
    await processar('expirar-pagamento', DADOS);

    expect(expiradas).toEqual([[ANA, 'pag-1']]);
    expect(varreduras).toBe(0);
    expect(registro.avisos).toEqual([]);
    expect(registro.erros).toEqual([]);
  });

  it('varrer-pagamentos: roda a varredura, sem dados', async () => {
    await processar('varrer-pagamentos');

    expect(varreduras).toBe(1);
    expect(expiradas).toEqual([]);
  });

  it('job de outro nome: nada acontece', async () => {
    await processar('outro', DADOS);

    expect(varreduras).toBe(0);
    expect(expiradas).toEqual([]);
  });

  it.each([
    { tipo: 'confirmado' },
    { tipo: 'sem_efeito' },
    { tipo: 'expirado', semConsulta: false, tenantId: ANA, numeroPedido: 12 },
  ] as ResultadoExpiracao[])('não registra nada em %j', async (retorno) => {
    resultado = () => Promise.resolve(retorno);

    await processar('expirar-pagamento', DADOS);

    expect(registro.avisos).toEqual([]);
    expect(registro.erros).toEqual([]);
  });

  it('E3-7 b, RNF13: expirado com outro valor aprovado: log de erro com a loja, o número do pedido e os dois valores', async () => {
    resultado = () =>
      Promise.resolve({
        tipo: 'expirado',
        semConsulta: false,
        tenantId: ANA,
        numeroPedido: 12,
        valorDivergente: {
          tenantId: ANA,
          numeroPedido: 12,
          valorCobrado: 3500,
          valorRecebido: 1,
        },
      });

    await processar('expirar-pagamento', DADOS);

    expect(registro.erros).toEqual([
      expect.stringContaining(
        'PIX expirado: o provedor aprovou um valor diferente do cobrado (cobrado 3500, recebido 1)',
      ),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
    expect(registro.avisos).toEqual([]);
  });

  it('RNF13: expirado sem conferir o provedor: aviso com a loja e o número do pedido, sem Copia e Cola', async () => {
    resultado = () =>
      Promise.resolve({
        tipo: 'expirado',
        semConsulta: true,
        tenantId: ANA,
        numeroPedido: 12,
      });

    await processar('expirar-pagamento', DADOS);

    expect(registro.avisos).toEqual([
      expect.stringContaining('PIX expirado sem conferir o pagamento'),
    ]);
    expect(registro.avisos[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('RNF02: a falha do caso de uso chega ao BullMQ, para o job ser repetido', async () => {
    resultado = () => Promise.reject(new Error('banco fora'));

    await expect(processar('expirar-pagamento', DADOS)).rejects.toThrow(
      'banco fora',
    );
  });

  it('ao desligar, fecha o worker da fila', async () => {
    iniciar();

    await consumidor.beforeApplicationShutdown();

    expect(fechados).toBe(1);
  });

  describe('o job repetido da varredura (seção 11.18)', () => {
    it('ao subir, registra a varredura a cada 5 minutos, com um identificador fixo e as tentativas padrão', () => {
      iniciar();

      expect(agendas).toEqual([
        {
          id: 'varredura-pagamentos-pix',
          repeticao: { every: 300_000 },
          modelo: {
            name: 'varrer-pagamentos',
            opts: expect.objectContaining({ attempts: 5 }) as unknown,
          },
        },
      ]);
    });

    it('Redis fora: a falha vira log de erro e a subida segue', async () => {
      agendar = () => Promise.reject(new Error('sem conexão'));

      expect(iniciar).not.toThrow();
      await new Promise((resolver) => setImmediate(resolver));

      expect(registro.erros).toEqual([
        expect.stringContaining('Falha ao agendar a varredura'),
      ]);
    });
  });
});
