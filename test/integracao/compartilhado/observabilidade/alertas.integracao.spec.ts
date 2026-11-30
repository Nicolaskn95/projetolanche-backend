import { Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';
import { EnvioEmailSmtp } from '../../../../src/compartilhado/email/envio-email.smtp';
import {
  FILA_ESTORNOS_PIX,
  FILA_EXPIRACAO_PIX,
} from '../../../../src/compartilhado/filas/filas';
import { Alertador } from '../../../../src/compartilhado/observabilidade/alertador';
import { criarLeitorFilasBullmq } from '../../../../src/compartilhado/observabilidade/leitor-filas.bullmq';
import {
  apagarEmailsPara,
  emailsPara,
  esperarEmailPara,
} from '../../../apoio/mailpit';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

const configuracao = lerConfiguracao(process.env);
const DESTINO = 'alertas-fila@exemplo.test';

describe('Alertas de fila (Redis e Mailpit do docker-compose; seção 11.44)', () => {
  let redis: Redis;
  let leitor: ReturnType<typeof criarLeitorFilasBullmq>;
  let envio: EnvioEmailSmtp;
  let relogio: RelogioFixo;
  let alertador: Alertador;
  let estornos: Queue;
  let expiracao: Queue;

  beforeAll(() => {
    Logger.overrideLogger(false);
    redis = new Redis(configuracao.redisUrl, { maxRetriesPerRequest: 1 });
    estornos = new Queue(FILA_ESTORNOS_PIX, { connection: redis });
    expiracao = new Queue(FILA_EXPIRACAO_PIX, { connection: redis });
    leitor = criarLeitorFilasBullmq(redis);
    envio = new EnvioEmailSmtp(configuracao.smtp, configuracao.emailRemetente);
  });

  beforeEach(async () => {
    await estornos.obliterate({ force: true });
    await expiracao.obliterate({ force: true });
    await apagarEmailsPara(DESTINO);
    relogio = new RelogioFixo(new Date());
    alertador = new Alertador(
      envio,
      leitor,
      relogio,
      new Logger('Teste'),
      DESTINO,
    );
  });

  afterAll(async () => {
    await estornos.obliterate({ force: true });
    await expiracao.obliterate({ force: true });
    await leitor.fechar();
    await estornos.close();
    await expiracao.close();
    envio.onApplicationShutdown();
    redis.disconnect();
  });

  it('mais de 100 jobs esperando: e-mail no Mailpit; repetido em 30 min não; depois de 30 min sim', async () => {
    await estornos.addBulk(
      Array.from({ length: 101 }, () => ({
        name: 'estornar-pagamento',
        data: {},
      })),
    );
    await alertador.verificarFilas();
    const email = await esperarEmailPara(DESTINO);
    expect(email.assunto).toBe('[Alerta] Fila acumulada');
    expect(email.texto).toContain(`Fila: ${FILA_ESTORNOS_PIX}`);
    expect(email.texto).toContain('Quantidade: 101');

    await alertador.verificarFilas();
    expect(await emailsPara(DESTINO)).toHaveLength(1);

    relogio.avancar(30 * 60_000);
    await alertador.verificarFilas();
    expect(await emailsPara(DESTINO)).toHaveLength(2);
  });

  it('job esperando há mais de 5 minutos (relógio adiantado) alerta', async () => {
    await estornos.add('estornar-pagamento', {});
    await alertador.verificarFilas();
    expect(await emailsPara(DESTINO)).toHaveLength(0);
    relogio.avancar(5 * 60_000 + 1000);
    await alertador.verificarFilas();
    expect((await esperarEmailPara(DESTINO)).texto).toContain(
      `Fila: ${FILA_ESTORNOS_PIX}`,
    );
  });

  it('jobs delayed não disparam alerta', async () => {
    await expiracao.addBulk(
      Array.from({ length: 150 }, () => ({
        name: 'expirar-pagamento',
        data: {},
        opts: { delay: 3_600_000 },
      })),
    );
    relogio.avancar(10 * 60_000);
    await alertador.verificarFilas();
    expect(await emailsPara(DESTINO)).toHaveLength(0);
  });

  it('Redis fora: alerta "filas ilegíveis" sem derrubar nada', async () => {
    const fora = new Redis(configuracao.redisUrl, { maxRetriesPerRequest: 1 });
    fora.disconnect();
    const leitorFora = criarLeitorFilasBullmq(fora);
    const alertadorFora = new Alertador(
      envio,
      leitorFora,
      relogio,
      new Logger('Teste'),
      DESTINO,
    );
    await alertadorFora.verificarFilas();
    expect((await esperarEmailPara(DESTINO)).assunto).toBe(
      '[Alerta] Filas ilegíveis',
    );
    await leitorFora.fechar().catch(() => undefined);
  });
});
