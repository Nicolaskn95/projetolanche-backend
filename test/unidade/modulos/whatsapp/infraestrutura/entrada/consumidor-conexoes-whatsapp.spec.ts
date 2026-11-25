import { Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { AtualizarConexaoWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/atualizar-conexao-whatsapp.caso-de-uso';
import type { NotificarQrCodeWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/notificar-qr-code-whatsapp.caso-de-uso';
import type { VarrerConexoesWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/varrer-conexoes-whatsapp.caso-de-uso';
import {
  ConsumidorConexoesWhatsapp,
  type DadosAtualizarConexao,
  type DadosQrCode,
} from '../../../../../../src/modulos/whatsapp/infraestrutura/entrada/consumidor-conexoes-whatsapp';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');

describe('ConsumidorConexoesWhatsapp (fila conexoes-whatsapp, seções 11.23 e 11.26)', () => {
  let registro: RegistroFalso;
  let atualizadas: string[];
  let qrs: [string, string][];
  let varreduras: number;
  let falharAtualizacao: Error | null;
  let agendas: { id: string; repeticao: unknown; modelo: unknown }[];
  let agendar: () => Promise<unknown>;
  let fechados: number;
  let consumidor: ConsumidorConexoesWhatsapp;

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    atualizadas = [];
    qrs = [];
    varreduras = 0;
    falharAtualizacao = null;
    agendas = [];
    agendar = () => Promise.resolve({});
    fechados = 0;
    consumidor = new ConsumidorConexoesWhatsapp(
      {
        executar: (tenantId: string) => {
          if (falharAtualizacao !== null)
            return Promise.reject(falharAtualizacao);
          atualizadas.push(tenantId);
          return Promise.resolve();
        },
      } as unknown as AtualizarConexaoWhatsapp,
      {
        executar: (tenantId: string, codigoQr: string) => {
          qrs.push([tenantId, codigoQr]);
          return Promise.resolve();
        },
      } as unknown as NotificarQrCodeWhatsapp,
      {
        executar: () => {
          varreduras += 1;
          return Promise.resolve(0);
        },
      } as unknown as VarrerConexoesWhatsapp,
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

  const processar = (
    nome: string,
    data?: DadosAtualizarConexao | DadosQrCode,
  ) =>
    consumidor.process({
      name: nome,
      data,
    } as Job<DadosAtualizarConexao | DadosQrCode | undefined>);

  it('atualizar-conexao: chama o caso de uso com o tenantId do job', async () => {
    await processar('atualizar-conexao', { tenantId: ANA });

    expect(atualizadas).toEqual([ANA]);
    expect(qrs).toEqual([]);
    expect(varreduras).toBe(0);
  });

  it('qr-code: chama o caso de uso com o tenantId e o codigoQr sem logar o QR', async () => {
    await processar('qr-code', { tenantId: ANA, codigoQr: '2@qr-secreto' });

    expect(qrs).toEqual([[ANA, '2@qr-secreto']]);
    expect(registro.avisos).toEqual([]);
    expect(registro.erros).toEqual([]);
  });

  it('varrer-conexoes: executa a varredura', async () => {
    await processar('varrer-conexoes');

    expect(varreduras).toBe(1);
    expect(atualizadas).toEqual([]);
  });

  it('job desconhecido: nada acontece', async () => {
    await processar('outro', { tenantId: ANA });

    expect(varreduras).toBe(0);
    expect(atualizadas).toEqual([]);
    expect(qrs).toEqual([]);
  });

  it('RNF02: erro na atualização chega ao BullMQ para repetir o job', async () => {
    falharAtualizacao = new Error('Indisponivel');

    await expect(
      processar('atualizar-conexao', { tenantId: ANA }),
    ).rejects.toThrow('Indisponivel');
  });

  it('ao desligar, fecha o worker da fila', async () => {
    iniciar();

    await consumidor.beforeApplicationShutdown();

    expect(fechados).toBe(1);
  });

  describe('varredura repetida (seção 11.23)', () => {
    it('ao subir, registra varrer-conexoes a cada 5 minutos com identificador fixo e 5 tentativas', () => {
      iniciar();

      expect(agendas).toEqual([
        {
          id: 'varredura-conexoes-whatsapp',
          repeticao: { every: 300_000 },
          modelo: {
            name: 'varrer-conexoes',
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
