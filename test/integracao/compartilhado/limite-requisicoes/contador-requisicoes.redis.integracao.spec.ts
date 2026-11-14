import { Redis } from 'ioredis';

import { ContadorRequisicoesRedis } from '../../../../src/compartilhado/limite-requisicoes/contador-requisicoes.redis';

const CHAVE = 'limite-requisicoes:teste-contador';
const OUTRA_CHAVE = 'limite-requisicoes:teste-contador-outra';

const esperar = (milissegundos: number) =>
  new Promise((resolver) => setTimeout(resolver, milissegundos));

describe('ContadorRequisicoesRedis (contra o Redis de teste)', () => {
  let redis: Redis;
  let contador: ContadorRequisicoesRedis;

  beforeAll(() => {
    redis = new Redis(process.env.REDIS_URL as string);
    contador = new ContadorRequisicoesRedis(redis);
  });

  afterAll(async () => {
    await redis.del(CHAVE, OUTRA_CHAVE);
    redis.disconnect();
  });

  it('soma uma requisição por chamada', async () => {
    expect(await contador.contar(CHAVE, 60)).toBe(1);
    expect(await contador.contar(CHAVE, 60)).toBe(2);
    expect(await contador.contar(CHAVE, 60)).toBe(3);
  });

  it('cada chave tem a sua contagem', async () => {
    expect(await contador.contar(OUTRA_CHAVE, 60)).toBe(1);
  });

  it('a janela começa na primeira requisição e não é empurrada pelas seguintes', async () => {
    await redis.del(CHAVE);
    await contador.contar(CHAVE, 60);
    await redis.expire(CHAVE, 30);

    await contador.contar(CHAVE, 60);

    expect(await redis.ttl(CHAVE)).toBeLessThanOrEqual(30);
  });

  it('dura janelaSegundos e recomeça do zero quando acaba', async () => {
    await redis.del(CHAVE);
    await contador.contar(CHAVE, 1);
    expect(await redis.pttl(CHAVE)).toBeGreaterThan(900);

    await esperar(1100);

    expect(await contador.contar(CHAVE, 1)).toBe(1);
  });
});
