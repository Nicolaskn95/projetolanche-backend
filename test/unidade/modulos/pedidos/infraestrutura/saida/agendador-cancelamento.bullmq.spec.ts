import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { DadosCancelamentoAutomatico } from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-cancelamento-automatico';
import { AgendadorCancelamentoBullmq } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/agendador-cancelamento.bullmq';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const AGORA = new Date('2026-11-21T22:00:00.000Z');
const LIMITE = new Date('2026-11-21T22:15:00.000Z');

describe('AgendadorCancelamentoBullmq (fila cancelamento-automatico, RF37)', () => {
  let adicionados: { nome: string; dados: unknown; opcoes: unknown }[];
  let adicionar: () => Promise<unknown>;
  let registro: RegistroFalso;
  let agendador: AgendadorCancelamentoBullmq;

  beforeEach(() => {
    adicionados = [];
    adicionar = () => Promise.resolve({});
    const fila = {
      name: 'cancelamento-automatico',
      add: (nome: string, dados: unknown, opcoes: unknown) => {
        adicionados.push({ nome, dados, opcoes });
        return adicionar();
      },
    } as unknown as Queue<DadosCancelamentoAutomatico>;
    agendador = new AgendadorCancelamentoBullmq(fila, new RelogioFixo(AGORA));
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('o job com a loja e o pedido, atraso até o limite, jobId aceite-<pedidoId> e 5 tentativas a partir de 10 s', async () => {
    await agendador.agendarCancelamento(ANA, 'ped-1', LIMITE, 12);

    expect(adicionados).toEqual([
      {
        nome: 'cancelar-por-falta-de-resposta',
        dados: { tenantId: ANA, pedidoId: 'ped-1' },
        opcoes: expect.objectContaining({
          jobId: 'aceite-ped-1',
          delay: 900_000,
          attempts: 5,
          backoff: { type: 'exponential', delay: 10_000 },
        }) as unknown,
      },
    ]);
    expect(registro.erros).toEqual([]);
  });

  it('RNF02: a fila fora não lança; o log leva a loja, o número do pedido e a fila', async () => {
    adicionar = () => Promise.reject(new Error('Redis fora'));

    await expect(
      agendador.agendarCancelamento(ANA, 'ped-1', LIMITE, 12),
    ).resolves.toBeUndefined();
    expect(registro.erros).toEqual([
      expect.stringContaining('Falha ao agendar o cancelamento automático.'),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12,"fila":"cancelamento-automatico","job":"cancelar-por-falta-de-resposta"`,
    );
  });
});
