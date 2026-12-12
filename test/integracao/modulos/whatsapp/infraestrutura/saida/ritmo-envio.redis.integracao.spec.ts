import { Redis } from 'ioredis';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { INTERVALO_ENVIO_MS } from '../../../../../../src/modulos/whatsapp/dominio/ritmo-envio';
import { CadenciaEnvioRedis } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/cadencia-envio.redis';
import { NumerosSemWhatsappRedis } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/numeros-sem-whatsapp.redis';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const NUMERO = '5513999990000';

describe('ritmo dos envios no Redis (RNF04)', () => {
  let redis: Redis;
  const limpar = async () => {
    const chaves = [
      ...(await redis.keys('whatsapp:cadencia:*')),
      ...(await redis.keys('whatsapp:sem-whatsapp:*')),
    ];
    if (chaves.length > 0) await redis.del(chaves);
  };

  beforeAll(() => {
    redis = new Redis(process.env.REDIS_URL as string);
  });
  beforeEach(limpar);
  afterAll(async () => {
    await limpar();
    redis.disconnect();
  });

  describe('CadenciaEnvioRedis', () => {
    let relogio: RelogioFixo;
    let cadencia: CadenciaEnvioRedis;
    let faixas: unknown[];

    beforeEach(() => {
      relogio = new RelogioFixo();
      faixas = [];
      cadencia = new CadenciaEnvioRedis(redis, relogio, (faixa) => {
        faixas.push(faixa);
        return 5000;
      });
    });

    const espera = async (tenantId = ANA) =>
      (await cadencia.reservar(tenantId)).getTime() - relogio.agora().getTime();

    it('a primeira sai agora e as seguintes, um intervalo sorteado depois da anterior', async () => {
      expect([await espera(), await espera(), await espera()]).toEqual([
        0, 5000, 10000,
      ]);
      expect(faixas).toEqual(Array(3).fill(INTERVALO_ENVIO_MS));
    });

    it('reservas simultâneas nunca recebem o mesmo horário', async () => {
      const esperas = await Promise.all(
        Array.from({ length: 5 }, () => espera()),
      );

      expect(esperas.sort((a, b) => a - b)).toEqual([
        0, 5000, 10000, 15000, 20000,
      ]);
    });

    it('uma loja não espera pela outra', async () => {
      await espera(ANA);

      expect(await espera(BETO)).toBe(0);
    });

    it('depois de um tempo parada, a loja volta a enviar na hora', async () => {
      await espera();
      relogio.avancar(60_000);

      expect(await espera()).toBe(0);
    });

    it('a chave some sozinha quando a loja para de enviar', async () => {
      await espera();

      const validade = await redis.pttl(`whatsapp:cadencia:${ANA}`);
      expect(validade).toBeGreaterThan(0);
      expect(validade).toBeLessThanOrEqual(5000);
    });
  });

  describe('NumerosSemWhatsappRedis', () => {
    it('lembra só o número registrado, por um dia e sem gravar o telefone', async () => {
      const numeros = new NumerosSemWhatsappRedis(redis);
      expect(await numeros.contem(NUMERO)).toBe(false);

      await numeros.registrar(NUMERO);

      expect(await numeros.contem(NUMERO)).toBe(true);
      expect(await numeros.contem('5513999990001')).toBe(false);
      const [chave] = await redis.keys('whatsapp:sem-whatsapp:*');
      expect(chave).not.toContain(NUMERO);
      const validade = await redis.ttl(chave);
      expect(validade).toBeGreaterThan(86_000);
      expect(validade).toBeLessThanOrEqual(86_400);
    });
  });
});
