import { Logger } from '@nestjs/common';
import { DelayedError, type Job } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { EnviarMensagemEntregadorCancelamento } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-entregador-cancelamento.caso-de-uso';
import type { EnviarMensagemEntregador } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-entregador.caso-de-uso';
import type {
  EnviarMensagemStatus,
  ResultadoMensagemStatus,
} from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-status.caso-de-uso';
import {
  ATRASO_ACEITO_MS,
  ConsumidorEnvioWhatsapp,
  EnvioIndisponivel,
  type DadosMensagemStatus,
} from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-envio-whatsapp';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const DADOS: DadosMensagemStatus = {
  tenantId: ANA,
  pedidoId: 'ped-1',
  status: 'confirmado',
};

describe('ConsumidorEnvioWhatsapp (fila envio-whatsapp, seção 11.24)', () => {
  let registro: RegistroFalso;
  let chamadas: unknown[][];
  let chamadasEntregador: unknown[][];
  let chamadasCancelamento: unknown[][];
  let resultado: () => Promise<ResultadoMensagemStatus | null>;
  let consumidor: ConsumidorEnvioWhatsapp;
  let relogio: RelogioFixo;
  let esperaDaLojaMs: number;
  let reservas: unknown[];

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    chamadas = [];
    relogio = new RelogioFixo();
    esperaDaLojaMs = 0;
    reservas = [];
    chamadasEntregador = [];
    chamadasCancelamento = [];
    resultado = () =>
      Promise.resolve({ decisao: 'concluir', numeroPedido: 12 });
    consumidor = new ConsumidorEnvioWhatsapp(
      {
        executar: (...argumentos: unknown[]) => {
          chamadas.push(argumentos);
          return resultado();
        },
      } as unknown as EnviarMensagemStatus,
      {
        executar: (...argumentos: unknown[]) => {
          chamadasEntregador.push(argumentos);
          return resultado();
        },
      } as unknown as EnviarMensagemEntregador,
      {
        executar: (...argumentos: unknown[]) => {
          chamadasCancelamento.push(argumentos);
          return resultado();
        },
      } as unknown as EnviarMensagemEntregadorCancelamento,
      {
        reservar: (tenantId) => {
          reservas.push(tenantId);
          return Promise.resolve(
            new Date(relogio.agora().getTime() + esperaDaLojaMs),
          );
        },
      },
      relogio,
    );
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  const job = (nome: string) =>
    ({ name: nome, data: DADOS }) as Job<DadosMensagemStatus>;
  const processar = () => consumidor.process(job('mensagem-status'));

  it('chama o caso de uso com a loja, o pedido e o status do job, sem log no sucesso', async () => {
    await processar();

    expect(chamadas).toEqual([[ANA, 'ped-1', 'confirmado']]);
    expect(registro.erros).toEqual([]);
    expect(registro.avisos).toEqual([]);
    expect(registro.infos).toEqual([]);
  });

  it('RF28: o job mensagem-entregador chama o caso de uso do entregador, só com a loja e o pedido', async () => {
    await consumidor.process(job('mensagem-entregador'));

    expect(chamadasEntregador).toEqual([[ANA, 'ped-1']]);
    expect(chamadas).toEqual([]);
  });

  it('RF28: o job mensagem-entregador-cancelamento chama só o caso de uso do aviso de cancelamento', async () => {
    await consumidor.process(job('mensagem-entregador-cancelamento'));

    expect(chamadasCancelamento).toEqual([[ANA, 'ped-1']]);
    expect(chamadasEntregador).toEqual([]);
    expect(chamadas).toEqual([]);
  });

  it('RNF04: a decisão de repetir vale também para o job do entregador', async () => {
    resultado = () => Promise.resolve({ decisao: 'repetir', numeroPedido: 12 });

    await expect(
      consumidor.process(job('mensagem-entregador')),
    ).rejects.toBeInstanceOf(EnvioIndisponivel);
  });

  it('job de outro nome não é tratado', async () => {
    await consumidor.process(job('outro-job'));

    expect(chamadas).toEqual([]);
    expect(chamadasEntregador).toEqual([]);
  });

  it('nada a enviar (pedido ausente ou anonimizado): termina sem log', async () => {
    resultado = () => Promise.resolve(null);

    await processar();

    expect(registro.infos).toEqual([]);
    expect(registro.avisos).toEqual([]);
  });

  it('RF30: loja sem conexão termina sem erro, com log de informação sem texto nem telefone', async () => {
    resultado = () =>
      Promise.resolve({ decisao: 'informar', numeroPedido: 12 });

    await expect(processar()).resolves.toBeUndefined();

    expect(registro.infos).toEqual([
      expect.stringContaining('Mensagem não enviada: WhatsApp sem conexão.'),
    ]);
    expect(registro.infos[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('número sem WhatsApp termina sem erro, com log de aviso', async () => {
    resultado = () => Promise.resolve({ decisao: 'avisar', numeroPedido: 12 });

    await expect(processar()).resolves.toBeUndefined();

    expect(registro.avisos).toEqual([
      expect.stringContaining('Mensagem não enviada: número sem WhatsApp.'),
    ]);
    expect(registro.avisos[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('RNF04: Evolution API fora lança, para o BullMQ repetir o job', async () => {
    resultado = () => Promise.resolve({ decisao: 'repetir', numeroPedido: 12 });

    await expect(processar()).rejects.toBeInstanceOf(EnvioIndisponivel);
  });

  it('RNF04: envio sem confirmação não lança (não repete, para não duplicar) e deixa log de aviso', async () => {
    resultado = () =>
      Promise.resolve({ decisao: 'nao_repetir', numeroPedido: 12 });

    await expect(processar()).resolves.toBeUndefined();

    expect(registro.avisos).toEqual([
      expect.stringContaining('Envio sem confirmação: não será repetido.'),
    ]);
    expect(registro.avisos[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  describe('horário da loja (RNF04)', () => {
    let passos: unknown[][];
    const jobComHorario = (envioEm?: number) =>
      ({
        name: 'mensagem-status',
        data: { ...DADOS, envioEm },
        updateData: (dados: unknown) => {
          passos.push(['updateData', dados]);
          return Promise.resolve();
        },
        moveToDelayed: (...argumentos: unknown[]) => {
          passos.push(['moveToDelayed', ...argumentos]);
          return Promise.resolve();
        },
      }) as unknown as Job<DadosMensagemStatus>;
    const agora = () => relogio.agora().getTime();

    beforeEach(() => {
      passos = [];
    });

    it('com horário livre, envia na hora', async () => {
      await consumidor.process(jobComHorario(), 'tok');

      expect(reservas).toEqual([ANA]);
      expect(passos).toEqual([]);
      expect(chamadas).toHaveLength(1);
    });

    it('antes do horário, guarda a reserva no job, volta à fila e não envia', async () => {
      esperaDaLojaMs = 5000;

      await expect(
        consumidor.process(jobComHorario(), 'tok'),
      ).rejects.toBeInstanceOf(DelayedError);

      const envioEm = agora() + 5000;
      expect(passos).toEqual([
        ['updateData', { ...DADOS, envioEm }],
        ['moveToDelayed', envioEm, 'tok'],
      ]);
      expect(chamadas).toEqual([]);
    });

    it.each([0, ATRASO_ACEITO_MS])(
      'de volta no horário reservado (%i ms depois), envia sem reservar de novo',
      async (atraso) => {
        esperaDaLojaMs = 5000;

        await consumidor.process(jobComHorario(agora() - atraso), 'tok');

        expect(reservas).toEqual([]);
        expect(chamadas).toHaveLength(1);
      },
    );

    it('muito depois do horário (fila parada ou nova tentativa), reserva outro', async () => {
      esperaDaLojaMs = 5000;

      await expect(
        consumidor.process(
          jobComHorario(agora() - ATRASO_ACEITO_MS - 1),
          'tok',
        ),
      ).rejects.toBeInstanceOf(DelayedError);

      expect(reservas).toEqual([ANA]);
      expect(chamadas).toEqual([]);
    });
  });

  describe('evento de falha do BullMQ', () => {
    const falhar = (
      tentativas: number,
      erro: Error = new EnvioIndisponivel(ANA, 12),
    ) =>
      consumidor.aoFalhar(
        {
          data: DADOS,
          attemptsMade: tentativas,
          opts: { attempts: 5 },
        } as Job<DadosMensagemStatus>,
        erro,
      );

    it('antes da última tentativa: sem log', () => {
      falhar(4);

      expect(registro.erros).toEqual([]);
    });

    it('esgotadas as 5 tentativas: log de erro com a loja e o número do pedido', () => {
      falhar(5);

      expect(registro.erros).toEqual([
        expect.stringContaining(
          'Mensagem não enviada após todas as tentativas.',
        ),
      ]);
      expect(registro.erros[0]).toContain(
        `"tenantId":"${ANA}","numeroPedido":12`,
      );
    });

    it('falha inesperada na última tentativa: log com a loja e o id do pedido, sem a mensagem do erro', () => {
      falhar(5, new Error('texto secreto'));

      expect(registro.erros).toEqual([
        expect.stringContaining(
          'Mensagem não enviada após todas as tentativas.',
        ),
      ]);
      expect(registro.erros[0]).toContain(`"tenantId":"${ANA}"`);
      expect(registro.erros[0]).not.toContain('numeroPedido');
    });

    it('sem número de tentativas nas opções, a primeira falha já é a última', () => {
      consumidor.aoFalhar(
        { data: DADOS, attemptsMade: 1, opts: {} } as Job<DadosMensagemStatus>,
        new EnvioIndisponivel(ANA, 12),
      );

      expect(registro.erros).toHaveLength(1);
    });

    it('sem número de tentativas nas opções, antes de qualquer tentativa contada, sem log', () => {
      consumidor.aoFalhar(
        { data: DADOS, attemptsMade: 0, opts: {} } as Job<DadosMensagemStatus>,
        new EnvioIndisponivel(ANA, 12),
      );

      expect(registro.erros).toEqual([]);
    });

    it('com 0 tentativas permitidas, a falha já é a última', () => {
      consumidor.aoFalhar(
        {
          data: DADOS,
          attemptsMade: 0,
          opts: { attempts: 0 },
        } as Job<DadosMensagemStatus>,
        new EnvioIndisponivel(ANA, 12),
      );

      expect(registro.erros).toHaveLength(1);
    });

    it('job ausente: nada acontece', () => {
      consumidor.aoFalhar(undefined, new Error('x'));

      expect(registro.erros).toEqual([]);
    });
  });
});
