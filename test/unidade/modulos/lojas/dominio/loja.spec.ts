import { novaLoja } from '../../../../../src/modulos/lojas/dominio/loja';

describe('novaLoja', () => {
  it('cria a loja em teste, com horários vazios (fechada), a cor padrão e sem telefone nem endereço', () => {
    expect(novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' })).toEqual({
      nome: 'Lanche do Zé',
      slug: 'lanche-do-ze',
      corPrincipal: '#C2410C',
      situacao: 'teste',
      telefone: null,
      endereco: null,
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
