import type { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  categoriaSchema,
  produtoSchema,
  type Produto,
} from '../../../../../../src/contratos';
import { lerConfiguracao } from '../../../../../../src/compartilhado/configuracao/configuracao';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_GRUPOS_OPCOES } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/grupos-opcoes.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  baixar,
  fotoDeCelular,
  imagem,
} from '../../../../../apoio/imagens-teste';
import {
  BASE_CARDAPIO,
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';

describe('foto do produto (RF08, RNF17; aplicação inteira, contra o MongoDB e o MinIO de teste)', () => {
  const { armazenamento } = lerConfiguracao(process.env);
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;
  let burger: Produto;
  let pizzaDeBeto: Produto;
  const criados: [string, string][] = [];

  async function produto(token: string, nome: string): Promise<Produto> {
    const categoria = await painel.chamar('post', '/categorias', token, {
      nome: `Categoria ${nome}`,
    });
    const resposta = await painel.chamar('post', '/produtos', token, {
      categoriaId: categoriaSchema.parse(categoria.body).id,
      nome,
      descricao: '',
      preco: 2500,
      gruposOpcoesIds: [],
    });
    expect(resposta.status).toBe(201);
    const criado = produtoSchema.parse(resposta.body);
    criados.push([token, criado.id]);
    return criado;
  }

  const caminhoFoto = (produtoId: string) =>
    `${BASE_CARDAPIO}/produtos/${produtoId}/foto`;
  const enviar = (token: string | undefined, produtoId: string) => {
    const requisicao = request(app.getHttpServer()).put(caminhoFoto(produtoId));
    return token === undefined
      ? requisicao
      : requisicao.set('Authorization', `Bearer ${token}`);
  };
  const remover = (token: string | undefined, produtoId: string) => {
    const requisicao = request(app.getHttpServer()).delete(
      caminhoFoto(produtoId),
    );
    return token === undefined
      ? requisicao
      : requisicao.set('Authorization', `Bearer ${token}`);
  };
  const enviarPng = async (
    token: string | undefined,
    produtoId: string,
    largura = 400,
  ) =>
    enviar(token, produtoId).attach('arquivo', await imagem(largura), 'a.png');

  function fotoUrlDe(resposta: request.Response): string {
    expect(resposta.status).toBe(200);
    const { fotoUrl } = produtoSchema.parse(resposta.body);
    expect(fotoUrl).not.toBeNull();
    return fotoUrl as string;
  }

  const noCardapio = async (token: string, produtoId: string) =>
    (await painel.cardapio(token)).produtos.find(({ id }) => id === produtoId);

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app);
  });

  beforeEach(async () => {
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_GRUPOS_OPCOES,
      MODELO_PRODUTOS,
    );
    criados.length = 0;
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
    burger = await produto(ana, 'X-Burger');
    pizzaDeBeto = await produto(beto, 'Pizza');
  });

  afterEach(async () => {
    // Não deixa arquivo de teste no MinIO.
    for (const [token, produtoId] of criados) {
      await remover(token, produtoId);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  describe('PUT /api/painel/cardapio/produtos/:produtoId/foto', () => {
    it('aceite RF08 (imagens): foto de celular de cerca de 5 MB fica salva em WebP, com até 800 px e menos de 150 KB', async () => {
      const foto = await fotoDeCelular();
      expect(foto.length).toBeGreaterThan(4_500_000);
      expect(foto.length).toBeLessThan(6_000_000);

      const resposta = await enviar(ana, burger.id).attach('arquivo', foto, {
        filename: 'IMG_0001.jpg',
        contentType: 'image/jpeg',
      });

      const fotoUrl = fotoUrlDe(resposta);
      const arquivo = await baixar(fotoUrl);
      expect(arquivo.status).toBe(200);
      expect(arquivo.tipo).toBe('image/webp');
      expect(arquivo.conteudo.length).toBeLessThan(150 * 1024);
      expect(await sharp(arquivo.conteudo).metadata()).toMatchObject({
        format: 'webp',
        width: 800,
        height: 600,
      });
    }, 60_000);

    it('responde 200 com o produto inteiro e a fotoUrl em <tenantId>/produtos/<produtoId>/<aleatório>.webp; a foto sai no cardápio', async () => {
      const resposta = await enviarPng(ana, burger.id, 300);

      const fotoUrl = fotoUrlDe(resposta);
      expect(fotoUrl).toMatch(
        new RegExp(
          `^${armazenamento.urlPublica}/[0-9a-f]{24}/produtos/${burger.id}/[0-9a-f-]{36}\\.webp$`,
        ),
      );
      expect(resposta.body).toEqual({ ...burger, fotoUrl });
      expect(await noCardapio(ana, burger.id)).toEqual({ ...burger, fotoUrl });
      expect(
        await sharp((await baixar(fotoUrl)).conteudo).metadata(),
      ).toMatchObject({ format: 'webp', width: 300 });
    });

    it('trocar a foto gera chave nova e remove o arquivo anterior, sem tocar na de outra loja', async () => {
      const primeira = fotoUrlDe(await enviarPng(ana, burger.id));
      const doBeto = fotoUrlDe(await enviarPng(beto, pizzaDeBeto.id));

      const segunda = fotoUrlDe(await enviarPng(ana, burger.id, 500));

      expect(segunda).not.toBe(primeira);
      expect((await baixar(primeira)).status).toBe(404);
      expect((await baixar(segunda)).status).toBe(200);
      expect((await baixar(doBeto)).status).toBe(200);
    });

    it('editar o produto mantém a foto', async () => {
      const fotoUrl = fotoUrlDe(await enviarPng(ana, burger.id));

      const resposta = await painel.chamar(
        'put',
        `/produtos/${burger.id}`,
        ana,
        {
          categoriaId: burger.categoriaId,
          nome: 'X-Tudo',
          descricao: '',
          preco: 3000,
          gruposOpcoesIds: [],
        },
      );

      expect(resposta.status).toBe(200);
      expect(produtoSchema.parse(resposta.body).fotoUrl).toBe(fotoUrl);
    });

    it('sem arquivo: 400 VALIDACAO com o campo arquivo', async () => {
      const erro = erroDa(
        await enviar(ana, burger.id).field('nome', 'foto'),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map(({ campo }) => campo)).toEqual(['arquivo']);
    });

    it('acima de 10 MB: 413 IMAGEM_MUITO_GRANDE, sem mudar a foto', async () => {
      const grande = Buffer.concat([
        await imagem(400),
        Buffer.alloc(10_485_760),
      ]);

      erroDa(
        await enviar(ana, burger.id).attach('arquivo', grande, 'grande.png'),
        413,
        'IMAGEM_MUITO_GRANDE',
      );
      expect((await noCardapio(ana, burger.id))?.fotoUrl).toBeNull();
    });

    it('tipo conferido pelo conteúdo: GIF com nome e cabeçalho de PNG é 415 FORMATO_IMAGEM_INVALIDO', async () => {
      erroDa(
        await enviar(ana, burger.id).attach(
          'arquivo',
          await imagem(100, 'gif'),
          {
            filename: 'foto.png',
            contentType: 'image/png',
          },
        ),
        415,
        'FORMATO_IMAGEM_INVALIDO',
      );
      expect((await noCardapio(ana, burger.id))?.fotoUrl).toBeNull();
    });

    it('produto de outra loja ou inexistente: 404 PRODUTO_NAO_ENCONTRADO, sem mudar a foto dele', async () => {
      for (const produtoId of [pizzaDeBeto.id, INEXISTENTE]) {
        erroDa(await enviarPng(ana, produtoId), 404, 'PRODUTO_NAO_ENCONTRADO');
      }
      expect((await noCardapio(beto, pizzaDeBeto.id))?.fotoUrl).toBeNull();
    });

    it('id fora do formato: 400 VALIDACAO no campo produtoId', async () => {
      const erro = erroDa(await enviarPng(ana, 'abc'), 400, 'VALIDACAO');

      expect(erro.detalhes.map(({ campo }) => campo)).toEqual(['produtoId']);
    });
  });

  describe('DELETE /api/painel/cardapio/produtos/:produtoId/foto', () => {
    it('responde 204, apaga o arquivo e o produto fica com fotoUrl null; de novo, 204', async () => {
      const fotoUrl = fotoUrlDe(await enviarPng(ana, burger.id));

      const resposta = await remover(ana, burger.id);

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect((await baixar(fotoUrl)).status).toBe(404);
      expect((await noCardapio(ana, burger.id))?.fotoUrl).toBeNull();
      expect((await remover(ana, burger.id)).status).toBe(204);
    });

    it('produto de outra loja ou inexistente: 404 PRODUTO_NAO_ENCONTRADO, sem apagar a foto dele', async () => {
      const doBeto = fotoUrlDe(await enviarPng(beto, pizzaDeBeto.id));

      for (const produtoId of [pizzaDeBeto.id, INEXISTENTE]) {
        erroDa(await remover(ana, produtoId), 404, 'PRODUTO_NAO_ENCONTRADO');
      }
      expect((await baixar(doBeto)).status).toBe(200);
    });
  });

  it('DELETE do produto remove a foto do armazenamento', async () => {
    const fotoUrl = fotoUrlDe(await enviarPng(ana, burger.id));

    const resposta = await painel.chamar(
      'delete',
      `/produtos/${burger.id}`,
      ana,
    );

    expect(resposta.status).toBe(204);
    expect((await baixar(fotoUrl)).status).toBe(404);
  });

  describe('acesso, nas duas rotas', () => {
    it('responde 401 NAO_AUTENTICADO sem token e 403 ACESSO_NEGADO para o Super Admin', async () => {
      erroDa(await enviarPng(undefined, burger.id), 401, 'NAO_AUTENTICADO');
      erroDa(await remover(undefined, burger.id), 401, 'NAO_AUTENTICADO');
      erroDa(
        await enviarPng(tokenSuperAdmin(), burger.id),
        403,
        'ACESSO_NEGADO',
      );
      erroDa(await remover(tokenSuperAdmin(), burger.id), 403, 'ACESSO_NEGADO');
    });
  });
});
