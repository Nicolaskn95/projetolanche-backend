import { resumir, instantesDeDisparo } from '../../desempenho/estatistica';

describe('resumir', () => {
  it('calcula p50, p95 e maximo pelo metodo do posto mais proximo', () => {
    const amostras = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(resumir(amostras)).toEqual({
      quantidade: 100,
      p50: 50,
      p95: 95,
      maximo: 100,
    });
  });

  it('nao depende da ordem de entrada', () => {
    expect(resumir([30, 10, 20])).toEqual({
      quantidade: 3,
      p50: 20,
      p95: 30,
      maximo: 30,
    });
  });

  it('sem amostras devolve nulos, nao zero', () => {
    expect(resumir([])).toEqual({
      quantidade: 0,
      p50: null,
      p95: null,
      maximo: null,
    });
  });
});

describe('instantesDeDisparo', () => {
  it('espalha o ritmo por minuto em intervalos iguais (50/min = a cada 1200 ms)', () => {
    const t = instantesDeDisparo(50, 1);
    expect(t).toHaveLength(50);
    expect(t[0]).toBe(0);
    expect(t[1]).toBe(1200);
    expect(t[49]).toBe(58800);
  });

  it('10 minutos a 50 por minuto sao 500 pedidos', () => {
    expect(instantesDeDisparo(50, 10)).toHaveLength(500);
  });
});
