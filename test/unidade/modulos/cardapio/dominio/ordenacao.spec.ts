import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  emOrdem,
  novaOrdem,
  proximaOrdem,
} from '../../../../../src/modulos/cardapio/dominio/ordenacao';

function erroDe(executar: () => unknown): ErroAplicacao {
  try {
    executar();
  } catch (erro) {
    if (erro instanceof ErroAplicacao) return erro;
    throw erro;
  }
  throw new Error('Era esperado um erro.');
}

describe('novaOrdem (reordenação com lista completa)', () => {
  const existentes = ['a', 'b', 'c'];

  it('com a lista exata, numera a nova ordem de 0 em diante', () => {
    expect(novaOrdem(existentes, ['c', 'a', 'b'])).toEqual([
      { id: 'c', ordem: 0 },
      { id: 'a', ordem: 1 },
      { id: 'b', ordem: 2 },
    ]);
  });

  it.each([
    ['falta um item', ['c', 'a']],
    ['sobra um item', ['c', 'a', 'b', 'd']],
    ['troca um item por outro de fora', ['c', 'a', 'd']],
    ['a lista é vazia', []],
  ])('responde ORDEM_INVALIDA quando %s', (_caso, ids) => {
    const erro = erroDe(() => novaOrdem(existentes, ids));

    expect(erro.codigo).toBe('ORDEM_INVALIDA');
    expect(erro.message).toBe(
      'A lista não corresponde aos itens atuais. Atualize a página e tente de novo.',
    );
    expect(erro.detalhes).toEqual([]);
  });

  it('aceita a lista vazia quando não há itens', () => {
    expect(novaOrdem([], [])).toEqual([]);
  });
});

describe('proximaOrdem (item novo entra no fim)', () => {
  it('é 0 quando não há itens', () => {
    expect(proximaOrdem([])).toBe(0);
  });

  it('vem depois da maior ordem, mesmo com lacunas deixadas por exclusões', () => {
    expect(proximaOrdem([{ ordem: 0 }, { ordem: 4 }, { ordem: 2 }])).toBe(5);
  });
});

describe('emOrdem', () => {
  it('devolve os itens por ordem crescente, sem alterar a lista recebida', () => {
    const itens = [
      { id: 'b', ordem: 2 },
      { id: 'a', ordem: 0 },
      { id: 'c', ordem: 1 },
    ];

    expect(emOrdem(itens).map(({ id }) => id)).toEqual(['a', 'c', 'b']);
    expect(itens.map(({ id }) => id)).toEqual(['b', 'a', 'c']);
  });
});
