import {
  normalizarLugar,
  normalizarNomeLugar,
} from '../../../../../src/modulos/entregas/dominio/nome-lugar';

describe('normalizarNomeLugar (comparação de cidade e bairro, RF11)', () => {
  it.each([
    ['maiúsculas', 'CENTRO', 'centro'],
    ['acentos', 'São José', 'sao jose'],
    ['cedilha e til', 'Conceição', 'conceicao'],
    ['espaços nas pontas', '  centro  ', 'centro'],
    ['espaços repetidos no meio', 'vila   nova', 'vila nova'],
    ['tabulação e quebra contam como espaço', 'vila\t\n nova', 'vila nova'],
    ['tudo junto', '  São   JOSÉ ', 'sao jose'],
  ])('ignora %s', (_caso, nome, esperado) => {
    expect(normalizarNomeLugar(nome)).toBe(esperado);
  });

  it('mantém hífen e apóstrofo, que contam na comparação (ARQUITETURA.md, seção 12.1)', () => {
    expect(normalizarNomeLugar('Vila-Nova')).toBe('vila-nova');
    expect(normalizarNomeLugar("Olho D'Água")).toBe("olho d'agua");
    expect(normalizarNomeLugar('Vila-Nova')).not.toBe(
      normalizarNomeLugar('Vila Nova'),
    );
  });

  it('normaliza cidade e bairro de um lugar', () => {
    expect(normalizarLugar(' São Paulo ', 'BELÉM')).toEqual({
      cidade: 'sao paulo',
      bairro: 'belem',
    });
  });
});
