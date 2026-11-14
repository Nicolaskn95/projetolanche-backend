// Executado pelo Jest em cada arquivo de integração, depois de preparar-ambiente.ts
// (jest.integracao.config.js). Todas as requisições dos testes vêm do mesmo IP; sem zerar os
// contadores antes de cada teste, o limite de requisições (10 por minuto por rota) derrubaria
// os testes de qualquer fatia que chame várias vezes as rotas de autenticação.
import { Redis } from 'ioredis';

import { PREFIXO_CHAVE_LIMITE } from '../../src/compartilhado/limite-requisicoes/limite-requisicoes';

let redis: Redis;

beforeAll(() => {
  redis = new Redis(process.env.REDIS_URL as string);
});

beforeEach(async () => {
  const chaves = await redis.keys(`${PREFIXO_CHAVE_LIMITE}:*`);
  if (chaves.length > 0) await redis.del(...chaves);
});

afterAll(() => {
  redis.disconnect();
});
