import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { AgendadorPixBullmq } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/agendador-pix.bullmq';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const AGORA = new Date('2026-11-21T22:00:00.000Z');
const VALIDADE = new Date('2026-11-21T22:15:00.000Z');

describe('AgendadorPixBullmq (fila expiracao-pix, seção 11.20)', () => {
  let adicionados: {
    fila: string;
    nome: string;
    dados: unknown;
    opcoes: unknown;
  }[];
  let adicionar: () => Promise<unknown>;
  let registro: RegistroFalso;
  let agendador: AgendadorPixBullmq;

  beforeEach(() => {
    adicionados = [];
    adicionar = () => Promise.resolve({});
    const fila = (nomeFila: string) =>
      ({
        add: (nome: string, dados: unknown, opcoes: unknown) => {
          adicionados.push({ fila: nomeFila, nome, dados, opcoes });
          return adicionar();
        },
      }) as unknown as Queue;
    agendador = new AgendadorPixBullmq(
      fila('expiracao'),
      fila('estornos'),
      fila('webhooks'),
      new RelogioFixo(AGORA),
    );
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('o job expirar-pagamento com a loja e o pagamento, atraso até a validade e o jobId do pagamento', async () => {
    await agendador.agendarExpiracao(ANA, 'pag-1', VALIDADE, 12);

    expect(adicionados).toEqual([
      {
        fila: 'expiracao',
        nome: 'expirar-pagamento',
        dados: { tenantId: ANA, pagamentoId: 'pag-1' },
        opcoes: expect.objectContaining({
          jobId: 'expirar-pag-1',
          delay: 900_000,
          attempts: 5,
          backoff: { type: 'exponential', delay: 30_000 },
        }) as unknown,
      },
    ]);
    expect(registro.erros).toEqual([]);
  });

  it('RNF02: a fila fora não lança; o log leva a loja e o número do pedido', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    await expect(
      agendador.agendarExpiracao(ANA, 'pag-1', VALIDADE, 12),
    ).resolves.toBeUndefined();
    expect(registro.erros).toEqual([
      expect.stringContaining('Falha ao agendar a expiração do PIX.'),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('RNF02: a fila lenta não segura a resposta além do tempo limite curto', async () => {
    jest.useFakeTimers();
    try {
      adicionar = () => new Promise(() => undefined);
      const agendamento = agendador.agendarExpiracao(
        ANA,
        'pag-1',
        VALIDADE,
        12,
      );
      await jest.advanceTimersByTimeAsync(1000);

      await expect(agendamento).resolves.toBeUndefined();
      expect(registro.erros).toEqual([
        expect.stringContaining('Tempo limite de 1000 ms esgotado.'),
      ]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('o job estornar-pagamento na fila de estornos, com o jobId do pagamento e 6 tentativas a partir de 1 minuto (seção 11.20)', async () => {
    await agendador.agendarEstorno(ANA, 'pag-1', 12);

    expect(adicionados).toEqual([
      {
        fila: 'estornos',
        nome: 'estornar-pagamento',
        dados: { tenantId: ANA, pagamentoId: 'pag-1' },
        opcoes: {
          attempts: 6,
          backoff: { type: 'exponential', delay: 60_000 },
          removeOnComplete: true,
          removeOnFail: 1000,
          jobId: 'estornar-pag-1',
        },
      },
    ]);
    expect(registro.erros).toEqual([]);
  });

  it('RNF02: a fila de estornos fora não lança; o log leva a loja e o número do pedido', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    await expect(
      agendador.agendarEstorno(ANA, 'pag-1', 12),
    ).resolves.toBeUndefined();
    expect(registro.erros).toEqual([
      expect.stringContaining('Falha ao agendar o estorno do PIX.'),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('E3-7 b: a reconsulta é o job notificacao-pagamento na fila webhooks-pix, com o jobId do pagamento e 5 tentativas a partir de 10 s', async () => {
    await agendador.agendarReconsulta(ANA, 'mercado_pago', '555', 'pag-1', 12);

    expect(adicionados).toEqual([
      {
        fila: 'webhooks',
        nome: 'notificacao-pagamento',
        dados: { provedor: 'mercado_pago', idExterno: '555' },
        opcoes: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 10_000 },
          removeOnComplete: true,
          removeOnFail: 1000,
          jobId: 'reconsultar-pag-1',
        },
      },
    ]);
  });

  it('RNF02: a fila fora não lança na reconsulta; o log leva a loja e o número do pedido', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    await expect(
      agendador.agendarReconsulta(ANA, 'mercado_pago', '555', 'pag-1', 12),
    ).resolves.toBeUndefined();
    expect(registro.erros).toEqual([
      expect.stringContaining(`Falha ao agendar a reconsulta do PIX.`),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });
});
