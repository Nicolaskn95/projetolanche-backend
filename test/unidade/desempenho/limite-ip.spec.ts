import { conferirLimitePorIp } from '../../desempenho/limite-ip';

/** Servidor falso: conta por "IP efetivo" e responde 429 depois de 10. */
function enviarFalso(ipEfetivo: (xff: string) => string) {
  const contagem = new Map<string, number>();
  return (xff: string) => {
    const ip = ipEfetivo(xff);
    const n = (contagem.get(ip) ?? 0) + 1;
    contagem.set(ip, n);
    return Promise.resolve(n > 10 ? 429 : 404);
  };
}

describe('conferirLimitePorIp', () => {
  it('independentes: o limite do primeiro IP nao atinge o segundo', async () => {
    const r = await conferirLimitePorIp(
      enviarFalso((xff) => xff),
      '203.0.113.7',
      '203.0.113.8',
    );
    expect(r).toBe('independentes');
  });

  it('dividem: com o X-Forwarded-For ignorado, o segundo IP ja nasce limitado', async () => {
    const r = await conferirLimitePorIp(
      enviarFalso(() => 'proxy'),
      '203.0.113.7',
      '203.0.113.8',
    );
    expect(r).toBe('dividem');
  });

  it('sem limite observado: 11 requisicoes seguidas sem 429 nao provam nada', async () => {
    const r = await conferirLimitePorIp(
      () => Promise.resolve(404),
      '203.0.113.7',
      '203.0.113.8',
    );
    expect(r).toBe('sem-limite-observado');
  });

  it('manda exatamente 11 requisicoes ao primeiro IP e 1 ao segundo', async () => {
    const vistos: string[] = [];
    await conferirLimitePorIp(
      (xff) => {
        vistos.push(xff);
        return Promise.resolve(vistos.length > 10 ? 429 : 404);
      },
      'A',
      'B',
    );
    expect(vistos.filter((v) => v === 'A')).toHaveLength(11);
    expect(vistos.filter((v) => v === 'B')).toHaveLength(1);
  });
});
