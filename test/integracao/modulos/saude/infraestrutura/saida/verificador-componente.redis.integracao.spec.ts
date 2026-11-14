import type { Redis } from 'ioredis';

import { criarConexaoRedis } from '../../../../../../src/compartilhado/filas/conexao-redis';
import { VerificadorRedis } from '../../../../../../src/modulos/saude/infraestrutura/saida/verificador-componente.redis';

describe('VerificadorRedis', () => {
  let redis: Redis | undefined;

  afterEach(() => {
    redis?.disconnect();
    redis = undefined;
  });

  it('resolve quando o Redis responde', async () => {
    redis = criarConexaoRedis(process.env.REDIS_URL ?? '');

    await expect(
      new VerificadorRedis(redis).verificar(),
    ).resolves.toBeUndefined();
  });

  it('rejeita em pouco tempo quando o Redis não está acessível, sem esperar a reconexão', async () => {
    redis = criarConexaoRedis('redis://127.0.0.1:1');
    const inicio = Date.now();

    await expect(new VerificadorRedis(redis).verificar()).rejects.toThrow();
    expect(Date.now() - inicio).toBeLessThan(2000);
  });
});
