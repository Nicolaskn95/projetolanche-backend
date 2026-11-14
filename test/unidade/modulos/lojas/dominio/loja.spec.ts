import { novaLoja } from '../../../../../src/modulos/lojas/dominio/loja';

describe('novaLoja', () => {
  it('cria a loja em teste, com horários vazios (fechada) e a cor padrão', () => {
    expect(novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' })).toEqual({
      nome: 'Lanche do Zé',
      slug: 'lanche-do-ze',
      corPrincipal: '#C2410C',
      situacao: 'teste',
      horarios: {
        domingo: [],
        segunda: [],
        terca: [],
        quarta: [],
        quinta: [],
        sexta: [],
        sabado: [],
      },
    });
  });
});
