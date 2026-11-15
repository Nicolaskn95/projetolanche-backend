import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  conferirOpcoesEnviadas,
  emOrdemDeNome,
  noPainel,
  type GrupoOpcoes,
  type Opcao,
} from '../../../../../src/modulos/cardapio/dominio/grupo-opcoes';

function erroDe(executar: () => unknown): ErroAplicacao {
  try {
    executar();
  } catch (erro) {
    if (erro instanceof ErroAplicacao) return erro;
    throw erro;
  }
  throw new Error('Era esperado um erro.');
}

const opcao = (id: string, nome = `Opção ${id}`): Opcao => ({
  id,
  nome,
  precoAdicional: 0,
  esgotada: false,
});

const enviada = (id?: string) => ({
  ...(id === undefined ? {} : { id }),
  nome: 'Bacon',
  precoAdicional: 300,
  esgotada: false,
});

describe('conferirOpcoesEnviadas (edição da lista de opções do grupo)', () => {
  const atuais = [opcao('a'), opcao('b'), opcao('c')];

  it('aceita opções do grupo em qualquer ordem, opções novas sem id e a ausência de opções atuais', () => {
    expect(() =>
      conferirOpcoesEnviadas(atuais, [
        enviada('c'),
        enviada(),
        enviada('a'),
        enviada(),
      ]),
    ).not.toThrow();
  });

  it('responde OPCAO_NAO_ENCONTRADA quando um id não é de opção do grupo', () => {
    const erro = erroDe(() =>
      conferirOpcoesEnviadas(atuais, [enviada('a'), enviada('z')]),
    );

    expect(erro.codigo).toBe('OPCAO_NAO_ENCONTRADA');
    expect(erro.message).toBe('Opção não encontrada.');
    expect(erro.detalhes).toEqual([]);
  });

  it('responde VALIDACAO apontando o campo quando o mesmo id vem duas vezes', () => {
    const erro = erroDe(() =>
      conferirOpcoesEnviadas(atuais, [
        enviada('a'),
        enviada(),
        enviada('b'),
        enviada('a'),
      ]),
    );

    expect(erro.codigo).toBe('VALIDACAO');
    expect(erro.message).toBe('Confira os campos informados.');
    expect(erro.detalhes).toEqual([
      { campo: 'opcoes.3.id', mensagem: 'Há opção repetida no grupo.' },
    ]);
  });
});

describe('emOrdemDeNome (grupos na tela de gestão)', () => {
  const grupo = (nome: string): GrupoOpcoes => ({
    id: nome,
    nome,
    minimo: 0,
    maximo: 1,
    opcoes: [opcao('a')],
  });

  it('ordena pelo nome em português, sem alterar a lista recebida', () => {
    const grupos = [
      grupo('Molhos'),
      grupo('Adicionais'),
      grupo('Ponto da carne'),
      grupo('Óleo'),
      grupo('bebida'),
    ];

    expect(emOrdemDeNome(grupos).map(({ nome }) => nome)).toEqual([
      'Adicionais',
      'bebida',
      'Molhos',
      'Óleo',
      'Ponto da carne',
    ]);
    expect(grupos[0].nome).toBe('Molhos');
  });
});

describe('noPainel (grupo como a tela de gestão o recebe)', () => {
  it('acrescenta quantidadeProdutos: quantos dos produtos recebidos usam o grupo', () => {
    const grupo: GrupoOpcoes = {
      id: 'g',
      nome: 'Adicionais',
      minimo: 0,
      maximo: 2,
      opcoes: [opcao('a')],
    };
    const usando = (...gruposOpcoesIds: string[]) => ({ gruposOpcoesIds });

    expect(noPainel(grupo, [])).toEqual({ ...grupo, quantidadeProdutos: 0 });
    expect(
      noPainel(grupo, [usando('x', 'g'), usando(), usando('g'), usando('x')]),
    ).toEqual({ ...grupo, quantidadeProdutos: 2 });
  });
});
