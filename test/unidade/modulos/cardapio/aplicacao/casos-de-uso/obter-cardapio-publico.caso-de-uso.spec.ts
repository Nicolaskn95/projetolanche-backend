import { cardapioPublicoSchema } from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { ObterCardapioPublico } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/obter-cardapio-publico.caso-de-uso';
import { ServicoLojasPublicas } from '../../../../../../src/modulos/lojas/aplicacao/servico-lojas-publicas';
import { novaLoja } from '../../../../../../src/modulos/lojas/dominio/loja';
import { gravacaoImagensEmMemoria } from '../../../../../apoio/gravacao-imagens.memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioCategoriasMemoria } from '../../../../../apoio/repositorio-categorias.memoria';
import { RepositorioGruposOpcoesMemoria } from '../../../../../apoio/repositorio-grupos-opcoes.memoria';
import {
  CONEXAO_PIX_DE_TESTE,
  RepositorioLojasMemoria,
} from '../../../../../apoio/repositorio-lojas.memoria';
import { RepositorioProdutosMemoria } from '../../../../../apoio/repositorio-produtos.memoria';

describe('ObterCardapioPublico (cardápio do cliente final pelo slug, RF01)', () => {
  let lojas: RepositorioLojasMemoria;
  let categorias: RepositorioCategoriasMemoria;
  let grupos: RepositorioGruposOpcoesMemoria;
  let produtos: RepositorioProdutosMemoria;
  let cardapio: ObterCardapioPublico;
  let plataformaLigada: boolean;

  beforeEach(() => {
    plataformaLigada = true;
    lojas = new RepositorioLojasMemoria();
    categorias = new RepositorioCategoriasMemoria();
    grupos = new RepositorioGruposOpcoesMemoria();
    produtos = new RepositorioProdutosMemoria();
    const { gravacao } = gravacaoImagensEmMemoria();
    const servico = new ServicoLojasPublicas(
      lojas,
      gravacao,
      new RelogioFixo(),
    );
    cardapio = new ObterCardapioPublico(
      servico,
      servico,
      categorias,
      grupos,
      produtos,
      gravacao,
      {
        obter: () =>
          Promise.resolve({
            ativo: plataformaLigada,
            provedor: 'mercado_pago',
            exigeCpfPagador: false,
          }),
      },
    );
  });

  async function lojaComCardapio(slug: string) {
    const loja = await lojas.inserir(
      novaLoja({ nome: `Lanche ${slug}`, slug }),
    );
    const categoria = await categorias.inserir(loja.id, {
      nome: `Categoria de ${slug}`,
      ordem: 0,
      ativa: true,
    });
    const grupo = await grupos.inserir(loja.id, {
      nome: `Grupo de ${slug}`,
      minimo: 0,
      maximo: 1,
      opcoes: [{ nome: 'Opção', precoAdicional: 100, esgotada: false }],
    });
    await produtos.inserir(loja.id, {
      categoriaId: categoria.id,
      nome: `Produto de ${slug}`,
      descricao: '',
      preco: 2000,
      esgotado: false,
      ordem: 0,
      gruposOpcoesIds: [grupo.id],
      fotoChave: null,
    });
    return loja;
  }

  it('E6-11 (a): lê a definição de PIX a cada chamada; desligar tira o PIX da loja conectada e religar o devolve', async () => {
    const ana = await lojaComCardapio('ana');
    lojas.conectarPix(ana.id, CONEXAO_PIX_DE_TESTE);

    expect((await cardapio.obter('ana')).loja.pixDisponivel).toBe(true);
    plataformaLigada = false;
    expect((await cardapio.obter('ana')).loja.pixDisponivel).toBe(false);
    plataformaLigada = true;
    expect((await cardapio.obter('ana')).loja.pixDisponivel).toBe(true);
  });

  it('traz a loja do slug e só o cardápio dela', async () => {
    await lojaComCardapio('ana');
    await lojaComCardapio('beto');

    const resultado = await cardapio.obter('beto');

    expect(cardapioPublicoSchema.parse(resultado)).toEqual(resultado);
    expect(resultado.loja).toMatchObject({ nome: 'Lanche beto', slug: 'beto' });
    expect(resultado.categorias).toHaveLength(1);
    expect(resultado.categorias[0]).toMatchObject({
      nome: 'Categoria de beto',
      produtos: [
        {
          nome: 'Produto de beto',
          gruposOpcoes: [{ nome: 'Grupo de beto' }],
        },
      ],
    });
  });

  it('responde LOJA_NAO_ENCONTRADA para slug sem loja', async () => {
    await lojaComCardapio('ana');

    const erro: unknown = await cardapio
      .obter('outra')
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({ codigo: 'LOJA_NAO_ENCONTRADA' });
  });
});
