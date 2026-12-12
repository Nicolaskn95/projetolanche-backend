import {
  estimativaContingencia,
  faixaDaDistancia,
  linhaRetaMetros,
  tentativasDeLocalizacao,
} from '../../../../../src/modulos/entregas/dominio/calculo-raio';

const FAIXAS = [
  { tetoMetros: 1000, taxa: 300 },
  { tetoMetros: 2500, taxa: 500 },
];

describe('linhaRetaMetros (haversine, S6-9)', () => {
  it('o mesmo ponto está a zero metro', () => {
    const ponto = { latitude: -23.55, longitude: -46.63 };
    expect(linhaRetaMetros(ponto, ponto)).toBe(0);
  });

  it('um grau de latitude no equador vale cerca de 111,2 km', () => {
    const metros = linhaRetaMetros(
      { latitude: 0, longitude: 0 },
      { latitude: 1, longitude: 0 },
    );
    expect(metros).toBeCloseTo(111_195.08, 1);
  });

  it('Praça da Sé a Avenida Paulista (pontos públicos de São Paulo): cerca de 2,6 km', () => {
    const metros = linhaRetaMetros(
      { latitude: -23.55052, longitude: -46.63331 },
      { latitude: -23.56135, longitude: -46.65591 },
    );
    expect(metros).toBeGreaterThan(2500);
    expect(metros).toBeLessThan(2700);
  });

  it('é simétrica', () => {
    const a = { latitude: -23.5, longitude: -46.6 };
    const b = { latitude: -22.9, longitude: -43.2 };
    expect(linhaRetaMetros(a, b)).toBe(linhaRetaMetros(b, a));
  });
});

describe('estimativaContingencia (p9)', () => {
  it('multiplica a linha reta pelo fator e arredonda ao metro', () => {
    expect(estimativaContingencia(1000, 1.3)).toBe(1300);
    expect(estimativaContingencia(1000.4, 1.3)).toBe(1301);
    expect(estimativaContingencia(1000.3, 1.3)).toBe(1300);
  });

  it('arredonda para cima a partir de meio metro', () => {
    expect(estimativaContingencia(3, 1.5)).toBe(5);
    expect(estimativaContingencia(3, 1.4)).toBe(4);
  });
});

describe('faixaDaDistancia (p15, p22, S6-1)', () => {
  it('distância igual ao teto fica na faixa (inclusivo)', () => {
    expect(faixaDaDistancia(FAIXAS, 1000)).toEqual(FAIXAS[0]);
  });

  it('1 m acima do teto cai na faixa seguinte', () => {
    expect(faixaDaDistancia(FAIXAS, 1001)).toEqual(FAIXAS[1]);
  });

  it('igual ao raio ainda é atendida', () => {
    expect(faixaDaDistancia(FAIXAS, 2500)).toEqual(FAIXAS[1]);
  });

  it('acima do raio está fora', () => {
    expect(faixaDaDistancia(FAIXAS, 2501)).toBeNull();
  });

  it('arredonda ao metro antes de comparar', () => {
    expect(faixaDaDistancia(FAIXAS, 1000.4)).toEqual(FAIXAS[0]);
    expect(faixaDaDistancia(FAIXAS, 1000.5)).toEqual(FAIXAS[1]);
    expect(faixaDaDistancia(FAIXAS, 2500.4)).toEqual(FAIXAS[1]);
    expect(faixaDaDistancia(FAIXAS, 2500.5)).toBeNull();
  });

  it('sem faixas, nada é atendido', () => {
    expect(faixaDaDistancia([], 0)).toBeNull();
  });
});

describe('tentativasDeLocalizacao (S6-4)', () => {
  const endereco = {
    cep: '11010000',
    logradouro: 'Rua XV de Novembro',
    numero: '10',
    bairro: 'Centro',
    cidade: 'Santos',
    uf: 'SP',
  } as const;

  it('da mais precisa para a região maior: completo, rua e cidade, CEP, bairro e cidade, cidade', () => {
    expect(tentativasDeLocalizacao(endereco)).toEqual([
      endereco,
      { logradouro: 'Rua XV de Novembro', cidade: 'Santos', uf: 'SP' },
      { cep: '11010000' },
      { bairro: 'Centro', cidade: 'Santos', uf: 'SP' },
      { cidade: 'Santos', uf: 'SP' },
    ]);
  });
});
