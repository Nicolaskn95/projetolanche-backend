import { CriptografiaModule } from '../../../../../src/compartilhado/criptografia/criptografia.module';
import type { TestingModule } from '@nestjs/testing';

import {
  tenantIdDe,
  type TenantId,
} from '../../../../../src/compartilhado/tenant/tenant-id';
import { CardapioModule } from '../../../../../src/modulos/cardapio/cardapio.module';
import {
  CARDAPIO_PARA_PEDIDO,
  type CardapioParaPedido,
} from '../../../../../src/modulos/cardapio/aplicacao/portas/cardapio-para-pedido.porta';
import {
  REPOSITORIO_CATEGORIAS,
  type RepositorioCategorias,
} from '../../../../../src/modulos/cardapio/aplicacao/portas/repositorio-categorias.porta';
import {
  REPOSITORIO_GRUPOS_OPCOES,
  type RepositorioGruposOpcoes,
} from '../../../../../src/modulos/cardapio/aplicacao/portas/repositorio-grupos-opcoes.porta';
import {
  REPOSITORIO_PRODUTOS,
  type RepositorioProdutos,
} from '../../../../../src/modulos/cardapio/aplicacao/portas/repositorio-produtos.porta';
import { MODELO_CATEGORIAS } from '../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_GRUPOS_OPCOES } from '../../../../../src/modulos/cardapio/infraestrutura/saida/grupos-opcoes.esquema';
import { MODELO_PRODUTOS } from '../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';

describe('CardapioParaPedido (MongoDB de teste, RNF14)', () => {
  let modulo: TestingModule;
  let porta: CardapioParaPedido;
  let produtos: RepositorioProdutos;
  let categorias: RepositorioCategorias;
  let grupos: RepositorioGruposOpcoes;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, CardapioModule);
    porta = modulo.get(CARDAPIO_PARA_PEDIDO, { strict: false });
    produtos = modulo.get(REPOSITORIO_PRODUTOS, { strict: false });
    categorias = modulo.get(REPOSITORIO_CATEGORIAS, { strict: false });
    grupos = modulo.get(REPOSITORIO_GRUPOS_OPCOES, { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(
      modulo,
      MODELO_CATEGORIAS,
      MODELO_GRUPOS_OPCOES,
      MODELO_PRODUTOS,
    );
  });

  afterAll(async () => {
    await modulo.close();
  });

  function grupo(tenantId: TenantId, nome: string) {
    return grupos.inserir(tenantId, {
      nome,
      minimo: 0,
      maximo: 2,
      opcoes: [
        { nome: `${nome} 1`, precoAdicional: 300, esgotada: false },
        { nome: `${nome} 2`, precoAdicional: 0, esgotada: true },
      ],
    });
  }

  async function produto(
    tenantId: TenantId,
    nome: string,
    categoriaAtiva: boolean,
    gruposOpcoesIds: string[],
  ) {
    const categoria = await categorias.inserir(tenantId, {
      nome: `Categoria de ${nome}`,
      ordem: 0,
      ativa: categoriaAtiva,
    });
    return produtos.inserir(tenantId, {
      categoriaId: categoria.id,
      nome,
      descricao: '',
      preco: 2500,
      esgotado: false,
      ordem: 0,
      gruposOpcoesIds,
      fotoChave: null,
    });
  }

  it('traz os grupos na ordem de gruposOpcoesIds, com as opções na ordem do grupo', async () => {
    const molhos = await grupo(ANA, 'Molhos');
    const adicionais = await grupo(ANA, 'Adicionais');
    const lanche = await produto(ANA, 'X-Burger', true, [
      adicionais.id,
      molhos.id,
    ]);

    expect(await porta.obterProdutos(ANA, [lanche.id])).toEqual([
      {
        id: lanche.id,
        nome: 'X-Burger',
        preco: 2500,
        esgotado: false,
        categoriaAtiva: true,
        grupos: [adicionais, molhos],
      },
    ]);
  });

  it('marca o produto de categoria pausada', async () => {
    const doce = await produto(ANA, 'Pudim', false, []);

    expect(await porta.obterProdutos(ANA, [doce.id])).toEqual([
      expect.objectContaining({ id: doce.id, categoriaAtiva: false }),
    ]);
  });

  it('devolve só produtos da loja pedida: o de outra loja e o inexistente não vêm', async () => {
    const daAna = await produto(ANA, 'X-Burger', true, []);
    const doBeto = await produto(BETO, 'X-Salada', true, []);

    const lidos = await porta.obterProdutos(ANA, [
      daAna.id,
      doBeto.id,
      INEXISTENTE,
    ]);

    expect(lidos.map(({ id }) => id)).toEqual([daAna.id]);
    expect(await porta.obterProdutos(BETO, [daAna.id])).toEqual([]);
  });

  it('não traz grupo de outra loja, mesmo que o produto aponte para ele', async () => {
    const doBeto = await grupo(BETO, 'Adicionais');
    const daAna = await grupo(ANA, 'Molhos');
    const lanche = await produto(ANA, 'X-Burger', true, [doBeto.id, daAna.id]);

    const [lido] = await porta.obterProdutos(ANA, [lanche.id]);

    expect(lido.grupos).toEqual([daAna]);
  });
});
