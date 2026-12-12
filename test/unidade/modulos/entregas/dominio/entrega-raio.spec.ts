import {
  faltasParaAtivarRaio,
  modoRaioIncompleto,
  raioDe,
} from '../../../../../src/modulos/entregas/dominio/entrega-raio';

const PONTO = { latitude: -23.55, longitude: -46.63 };
const FAIXAS = [
  { tetoMetros: 1000, taxa: 300 },
  { tetoMetros: 2500, taxa: 500 },
];

describe('raioDe (p7)', () => {
  it('é o teto da última faixa', () => {
    expect(raioDe(FAIXAS)).toBe(2500);
  });

  it('com uma só faixa, é o teto dela', () => {
    expect(raioDe([{ tetoMetros: 100, taxa: 0 }])).toBe(100);
  });

  it('sem faixas, não há raio', () => {
    expect(raioDe([])).toBeNull();
  });
});

describe('faltasParaAtivarRaio (p11, p17)', () => {
  it('sem ponto e sem faixa, faltam os dois, o ponto primeiro', () => {
    expect(faltasParaAtivarRaio({ pontoLoja: null, faixas: [] })).toEqual([
      'pontoLoja',
      'faixas',
    ]);
  });

  it('sem ponto, falta só o ponto', () => {
    expect(faltasParaAtivarRaio({ pontoLoja: null, faixas: FAIXAS })).toEqual([
      'pontoLoja',
    ]);
  });

  it('sem faixa, falta só a faixa', () => {
    expect(faltasParaAtivarRaio({ pontoLoja: PONTO, faixas: [] })).toEqual([
      'faixas',
    ]);
  });

  it('com ponto e faixa, não falta nada', () => {
    expect(faltasParaAtivarRaio({ pontoLoja: PONTO, faixas: FAIXAS })).toEqual(
      [],
    );
  });
});

describe('modoRaioIncompleto', () => {
  it('tem um detalhe por falta, com o campo da tela', () => {
    const erro = modoRaioIncompleto(['pontoLoja', 'faixas']);
    expect(erro.codigo).toBe('MODO_RAIO_INCOMPLETO');
    expect(erro.detalhes.map((d) => d.campo)).toEqual(['pontoLoja', 'faixas']);
    expect(erro.detalhes[0]?.mensagem).toBe(
      'Confirme no mapa o ponto da loja.',
    );
    expect(erro.detalhes[1]?.mensagem).toBe(
      'Cadastre pelo menos uma faixa de distância.',
    );
  });
});
