import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { AgendadorMensagensBullmq } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/agendador-mensagens.bullmq';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');

describe('AgendadorMensagensBullmq (fila envio-whatsapp, seção 11.24)', () => {
  let adicionados: { nome: string; dados: unknown; opcoes: unknown }[];
  let adicionar: () => Promise<unknown>;
  let registro: RegistroFalso;
  let agendador: AgendadorMensagensBullmq;

  beforeEach(() => {
    adicionados = [];
    adicionar = () => Promise.resolve({});
    agendador = new AgendadorMensagensBullmq({
      add: (nome: string, dados: unknown, opcoes: unknown) => {
        adicionados.push({ nome, dados, opcoes });
        return adicionar();
      },
    } as unknown as Queue);
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('o job mensagem-status leva só identificadores, o jobId do pedido e status, 5 tentativas a partir de 30 s e 24 h no Redis', async () => {
    await agendador.agendarMensagemStatus(ANA, 'ped-1', 'em_preparo', 12);

    expect(adicionados).toEqual([
      {
        nome: 'mensagem-status',
        dados: { tenantId: ANA, pedidoId: 'ped-1', status: 'em_preparo' },
        opcoes: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: { age: 86_400 },
          removeOnFail: 1000,
          jobId: 'status-ped-1-em_preparo',
        },
      },
    ]);
    expect(registro.erros).toEqual([]);
  });

  it('RF28: o job mensagem-entregador leva só a loja e o pedido, com o jobId entregador-<pedidoId>', async () => {
    await agendador.agendarMensagemEntregador(ANA, 'ped-1', 12);

    expect(adicionados).toEqual([
      {
        nome: 'mensagem-entregador',
        dados: { tenantId: ANA, pedidoId: 'ped-1' },
        opcoes: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: { age: 86_400 },
          removeOnFail: 1000,
          jobId: 'entregador-ped-1',
        },
      },
    ]);
  });

  it('RF28: o aviso de cancelamento ao entregador tem o jobId entregador-cancelado-<pedidoId>', async () => {
    await agendador.agendarMensagemEntregadorCancelamento(ANA, 'ped-1', 12);

    expect(adicionados).toHaveLength(1);
    expect(adicionados[0].nome).toBe('mensagem-entregador-cancelamento');
    expect(adicionados[0].dados).toEqual({ tenantId: ANA, pedidoId: 'ped-1' });
    expect(adicionados[0].opcoes).toMatchObject({
      jobId: 'entregador-cancelado-ped-1',
    });
  });

  it('RNF04: a fila fora ao agendar a mensagem do entregador não lança; o log leva a loja e o número', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    await expect(
      agendador.agendarMensagemEntregador(ANA, 'ped-1', 12),
    ).resolves.toBeUndefined();
    expect(registro.erros).toEqual([
      expect.stringContaining('Falha ao agendar a mensagem do pedido.'),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
    expect(registro.erros[0]).toContain('Redis fora');
  });

  it('RNF04: a fila fora não lança; o log leva a loja e o número do pedido', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    await expect(
      agendador.agendarMensagemStatus(ANA, 'ped-1', 'novo', 12),
    ).resolves.toBeUndefined();
    expect(registro.erros).toEqual([
      expect.stringContaining('Falha ao agendar a mensagem do pedido.'),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
    expect(registro.erros[0]).toContain('Redis fora');
  });

  it('RNF04: a fila lenta não segura a resposta além de 1 s', async () => {
    jest.useFakeTimers();
    try {
      adicionar = () => new Promise(() => undefined);
      const agendamento = agendador.agendarMensagemStatus(
        ANA,
        'ped-1',
        'novo',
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
});
