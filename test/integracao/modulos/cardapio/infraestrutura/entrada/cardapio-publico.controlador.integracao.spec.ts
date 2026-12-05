import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cardapioPublicoSchema,
  categoriaSchema,
  grupoOpcoesSchema,
  lojaPainelSchema,
  produtoSchema,
  type CardapioPublico,
} from '../../../../../../src/contratos';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_GRUPOS_OPCOES } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/grupos-opcoes.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { imagem } from '../../../../../apoio/imagens-teste';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

/** Sábado, 14/11/2026, 19:30 em São Paulo. */
const SABADO_19H30 = new Date('2026-11-14T22:30:00.000Z');
/** Domingo, 15/11/2026, 00:00 em São Paulo. */
const DOMINGO_0H = new Date('2026-11-15T03:00:00.000Z');
/** Sábado seguinte, 21/11/2026, 18:00 em São Paulo: a próxima abertura depois de DOMINGO_0H. */
const PROXIMO_SABADO_18H = '2026-11-21T21:00:00.000Z';

const DADOS_LOJA = {
  nome: 'Lanche pub-ana',
  telefone: '11987654321',
  endereco: {
    cep: '01310100',
    logradouro: 'Avenida Paulista',
    numero: '1000',
    complemento: null,
    bairro: 'Bela Vista',
    cidade: 'São Paulo',
    uf: 'SP',
  },
};

describe('GET /api/publico/lojas/:slug/cardapio (RF01, RF02; aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let relogio: RelogioFixo;
  let ana: string;
  let beto: string;
  let burger: string;

  const publico = (slug: string) =>
    request(app.getHttpServer()).get(`/api/publico/lojas/${slug}/cardapio`);

  async function cardapioDe(slug: string): Promise<CardapioPublico> {
    const resposta = await publico(slug);
    expect(resposta.status).toBe(200);
    return cardapioPublicoSchema.parse(resposta.body);
  }

  function criado<T>(
    esquema: { parse(valor: unknown): T },
    resposta: request.Response,
  ): T {
    expect(resposta.status).toBe(201);
    return esquema.parse(resposta.body);
  }

  async function categoria(token: string, nome: string): Promise<string> {
    const resposta = await painel.chamar('post', '/categorias', token, {
      nome,
    });
    return criado(categoriaSchema, resposta).id;
  }

  async function produto(
    token: string,
    categoriaId: string,
    nome: string,
    gruposOpcoesIds: string[] = [],
  ): Promise<string> {
    const resposta = await painel.chamar('post', '/produtos', token, {
      categoriaId,
      nome,
      descricao: `Descrição de ${nome}`,
      preco: 2500,
      gruposOpcoesIds,
    });
    return criado(produtoSchema, resposta).id;
  }

  beforeAll(async () => {
    relogio = new RelogioFixo(new Date());
    app = await subirAplicacao({}, relogio);
    painel = clientePainel(app);
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_PRODUTOS,
      MODELO_GRUPOS_OPCOES,
    );
    ana = await painel.cadastrar('pub-ana');
    beto = await painel.cadastrar('pub-beto');

    const molhos = criado(
      grupoOpcoesSchema,
      await painel.chamar('post', '/grupos-opcoes', ana, {
        nome: 'Molhos',
        minimo: 1,
        maximo: 1,
        opcoes: [
          { nome: 'Barbecue', precoAdicional: 0, esgotada: false },
          { nome: 'Cheddar', precoAdicional: 300, esgotada: true },
        ],
      }),
    );
    const bebidas = await categoria(ana, 'Bebidas');
    const lanches = await categoria(ana, 'Lanches');
    const pausada = await categoria(ana, 'Pausada');
    const vazia = await categoria(ana, 'Vazia');
    await produto(ana, bebidas, 'Refrigerante');
    burger = await produto(ana, lanches, 'X-Burger', [molhos.id]);
    await produto(ana, lanches, 'X-Salada');
    await produto(ana, pausada, 'Escondido');
    await painel.chamar('patch', `/categorias/${pausada}/ativa`, ana, {
      ativa: false,
    });
    await painel.chamar('put', '/ordenacao/categorias', ana, {
      ids: [lanches, bebidas, pausada, vazia],
    });

    await produto(beto, await categoria(beto, 'Pizzas'), 'Calabresa');
    await request(app.getHttpServer())
      .put('/api/painel/loja/horarios')
      .set('Authorization', `Bearer ${ana}`)
      .send({
        horarios: {
          domingo: [],
          segunda: [],
          terca: [],
          quarta: [],
          quinta: [],
          sexta: [],
          sabado: [{ abertura: '18:00', fechamento: '23:00' }],
        },
      })
      .expect(200);
  });

  afterAll(async () => {
    await app.close();
  });

  it('aceite RF01: o slug traz só a loja dele e o cardápio dela', async () => {
    const deAna = await cardapioDe('lanche-pub-ana');
    const deBeto = await cardapioDe('lanche-pub-beto');

    expect(deAna.loja).toMatchObject({
      nome: 'Lanche pub-ana',
      slug: 'lanche-pub-ana',
    });
    expect(deBeto.loja.nome).toBe('Lanche pub-beto');
    expect(deBeto.categorias).toEqual([
      expect.objectContaining({
        nome: 'Pizzas',
        produtos: [expect.objectContaining({ nome: 'Calabresa' })],
      }),
    ]);
    expect(JSON.stringify(deAna)).not.toContain('Calabresa');
  });

  it('omite a categoria inativa e a sem produto e segue a ordem do lojista, com as opções esgotadas marcadas', async () => {
    const { categorias } = await cardapioDe('lanche-pub-ana');

    expect(categorias.map(({ nome }) => nome)).toEqual(['Lanches', 'Bebidas']);
    expect(categorias[0].produtos.map(({ nome }) => nome)).toEqual([
      'X-Burger',
      'X-Salada',
    ]);
    expect(categorias[0].produtos[0].gruposOpcoes).toEqual([
      expect.objectContaining({
        nome: 'Molhos',
        minimo: 1,
        maximo: 1,
        opcoes: [
          expect.objectContaining({ nome: 'Barbecue', esgotada: false }),
          expect.objectContaining({ nome: 'Cheddar', esgotada: true }),
        ],
      }),
    ]);
  });

  it('aceite RF08: depois de marcar o produto esgotado, a chamada seguinte já o traz marcado', async () => {
    const marcar = await painel.chamar(
      'patch',
      `/produtos/${burger}/esgotado`,
      ana,
      { esgotado: true },
    );
    expect(marcar.status).toBe(200);

    const { categorias } = await cardapioDe('lanche-pub-ana');

    expect(categorias[0].produtos[0]).toMatchObject({
      nome: 'X-Burger',
      esgotado: true,
    });
  });

  it('aceite RF12: cor e logo são os da loja do slug', async () => {
    await request(app.getHttpServer())
      .put('/api/painel/loja/cor-principal')
      .set('Authorization', `Bearer ${ana}`)
      .send({ corPrincipal: '#1D4ED8' })
      .expect(200);
    await request(app.getHttpServer())
      .put('/api/painel/loja/padrao-fundo')
      .set('Authorization', `Bearer ${ana}`)
      .send({ padraoFundo: 'ondas' })
      .expect(200);
    await request(app.getHttpServer())
      .put('/api/painel/loja/estilo-cabecalho')
      .set('Authorization', `Bearer ${ana}`)
      .send({ estiloCabecalho: 'capa' })
      .expect(200);
    const comCapa = lojaPainelSchema.parse(
      (
        await request(app.getHttpServer())
          .put('/api/painel/loja/capa')
          .set('Authorization', `Bearer ${ana}`)
          .attach('arquivo', await imagem(200), 'capa.png')
          .expect(200)
      ).body,
    );
    const comLogo = lojaPainelSchema.parse(
      (
        await request(app.getHttpServer())
          .put('/api/painel/loja/logo')
          .set('Authorization', `Bearer ${ana}`)
          .attach('arquivo', await imagem(200), 'logo.png')
          .expect(200)
      ).body,
    );

    try {
      const deAna = await cardapioDe('lanche-pub-ana');
      const deBeto = await cardapioDe('lanche-pub-beto');

      expect(deAna.loja.corPrincipal).toBe('#1D4ED8');
      expect(deAna.loja.padraoFundo).toBe('ondas');
      expect(deAna.loja.estiloCabecalho).toBe('capa');
      expect(deAna.loja.capaUrl).toBe(comCapa.capaUrl);
      expect(deAna.loja.capaUrl).not.toBeNull();
      expect(deAna.loja.logoUrl).toBe(comLogo.logoUrl);
      expect(deAna.loja.logoUrl).not.toBeNull();
      expect(deBeto.loja.corPrincipal).toBe('#C2410C');
      expect(deBeto.loja.padraoFundo).toBe('nenhum');
      expect(deBeto.loja.estiloCabecalho).toBe('toldo');
      expect(deBeto.loja.capaUrl).toBeNull();
      expect(deBeto.loja.logoUrl).toBeNull();
    } finally {
      await request(app.getHttpServer())
        .delete('/api/painel/loja/logo')
        .set('Authorization', `Bearer ${ana}`)
        .expect(204);
      await request(app.getHttpServer())
        .delete('/api/painel/loja/capa')
        .set('Authorization', `Bearer ${ana}`)
        .expect(204);
    }
  });

  it('aceite RF23: aberta é true dentro do horário e false fora dele, pelo relógio', async () => {
    relogio.avancar(SABADO_19H30.getTime() - relogio.agora().getTime());
    expect((await cardapioDe('lanche-pub-ana')).loja.aberta).toBe(true);
    expect((await cardapioDe('lanche-pub-beto')).loja.aberta).toBe(false);

    relogio.avancar(DOMINGO_0H.getTime() - SABADO_19H30.getTime());
    expect((await cardapioDe('lanche-pub-ana')).loja.aberta).toBe(false);
  });

  describe('disponibilidade para pedidos (RF20, RF24, E2-9) e regras de pedido (RF25)', () => {
    const lojaDa = (rota: string, token: string, corpo: object) =>
      request(app.getHttpServer())
        .put(`/api/painel/loja/${rota}`)
        .set('Authorization', `Bearer ${token}`)
        .send(corpo)
        .expect(200);

    const pausar = (token: string, pausada: boolean) =>
      request(app.getHttpServer())
        .patch('/api/painel/loja/pausada')
        .set('Authorization', `Bearer ${token}`)
        .send({ pausada })
        .expect(200);

    const relogioEm = (instante: Date) =>
      relogio.avancar(instante.getTime() - relogio.agora().getTime());

    async function disponibilidadeDe(slug: string) {
      const { loja } = await cardapioDe(slug);
      return {
        aberta: loja.aberta,
        recebendoPedidos: loja.recebendoPedidos,
        motivoIndisponibilidade: loja.motivoIndisponibilidade,
        proximaAberturaEm: loja.proximaAberturaEm,
      };
    }

    it('RF29 (seção 11.15): sem provedor PIX conectado, pixDisponivel é false', async () => {
      expect((await cardapioDe('lanche-pub-ana')).loja.pixDisponivel).toBe(
        false,
      );
    });

    const SEM_ENDERECO = {
      recebendoPedidos: false,
      motivoIndisponibilidade: 'sem_endereco',
      proximaAberturaEm: null,
    };

    it('E2-9: sem endereço não recebe pedidos, aberta, pausada ou fechada; com o endereço, volta a seguir horário e pausa', async () => {
      relogioEm(SABADO_19H30);
      expect(await disponibilidadeDe('lanche-pub-ana')).toEqual({
        aberta: true,
        ...SEM_ENDERECO,
      });

      await pausar(ana, true);
      expect(await disponibilidadeDe('lanche-pub-ana')).toEqual({
        aberta: true,
        ...SEM_ENDERECO,
      });
      await pausar(ana, false);

      relogioEm(DOMINGO_0H);
      expect(await disponibilidadeDe('lanche-pub-ana')).toEqual({
        aberta: false,
        ...SEM_ENDERECO,
      });

      await lojaDa('dados', ana, DADOS_LOJA);
      expect(await disponibilidadeDe('lanche-pub-ana')).toEqual({
        aberta: false,
        recebendoPedidos: false,
        motivoIndisponibilidade: 'fechada',
        proximaAberturaEm: PROXIMO_SABADO_18H,
      });

      relogioEm(SABADO_19H30);
      expect(await disponibilidadeDe('lanche-pub-ana')).toEqual({
        aberta: true,
        recebendoPedidos: true,
        motivoIndisponibilidade: null,
        proximaAberturaEm: null,
      });
    });

    it('RF20: fora do horário, não recebe pedidos e traz a próxima abertura', async () => {
      await lojaDa('dados', ana, DADOS_LOJA);
      relogioEm(DOMINGO_0H);

      expect(await disponibilidadeDe('lanche-pub-ana')).toEqual({
        aberta: false,
        recebendoPedidos: false,
        motivoIndisponibilidade: 'fechada',
        proximaAberturaEm: PROXIMO_SABADO_18H,
      });
    });

    it('RF24: depois de pausar, a chamada seguinte já traz pausada, sem próxima abertura, e só na loja pausada', async () => {
      await lojaDa('dados', ana, DADOS_LOJA);
      await lojaDa('dados', beto, { ...DADOS_LOJA, nome: 'Lanche pub-beto' });
      relogioEm(SABADO_19H30);

      await pausar(ana, true);
      try {
        expect(await disponibilidadeDe('lanche-pub-ana')).toEqual({
          aberta: true,
          recebendoPedidos: false,
          motivoIndisponibilidade: 'pausada',
          proximaAberturaEm: null,
        });
        expect(
          (await disponibilidadeDe('lanche-pub-beto')).motivoIndisponibilidade,
        ).toBe('fechada');

        relogioEm(DOMINGO_0H);
        expect(
          (await disponibilidadeDe('lanche-pub-ana')).motivoIndisponibilidade,
        ).toBe('pausada');
      } finally {
        await pausar(ana, false);
      }
      expect(await disponibilidadeDe('lanche-pub-ana')).toMatchObject({
        motivoIndisponibilidade: 'fechada',
      });
    });

    it('RF25: pedido mínimo e tempos estimados saem iguais aos de GET /api/painel/loja', async () => {
      await lojaDa('regras-pedido', ana, {
        pedidoMinimo: 3000,
        tempoEstimadoEntregaMinutos: 45,
        tempoEstimadoRetiradaMinutos: null,
      });
      const doPainel = lojaPainelSchema.parse(
        (
          await request(app.getHttpServer())
            .get('/api/painel/loja')
            .set('Authorization', `Bearer ${ana}`)
            .expect(200)
        ).body,
      );

      const { loja } = await cardapioDe('lanche-pub-ana');
      const { loja: deBeto } = await cardapioDe('lanche-pub-beto');

      expect(loja).toMatchObject({
        pedidoMinimo: 3000,
        tempoEstimadoEntregaMinutos: 45,
        tempoEstimadoRetiradaMinutos: null,
      });
      expect({
        pedidoMinimo: loja.pedidoMinimo,
        tempoEstimadoEntregaMinutos: loja.tempoEstimadoEntregaMinutos,
        tempoEstimadoRetiradaMinutos: loja.tempoEstimadoRetiradaMinutos,
      }).toEqual({
        pedidoMinimo: doPainel.pedidoMinimo,
        tempoEstimadoEntregaMinutos: doPainel.tempoEstimadoEntregaMinutos,
        tempoEstimadoRetiradaMinutos: doPainel.tempoEstimadoRetiradaMinutos,
      });
      expect(deBeto).toMatchObject({
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
    });

    it('E2-9: loja gravada antes da etapa 2, sem endereço nem campos novos no documento, sai com sem_endereco', async () => {
      await painel.cadastrar('pub-antiga');
      const lojas = app.get<Model<DocumentoLoja>>(getModelToken(MODELO_LOJAS));
      await lojas.collection.updateOne(
        { slug: 'lanche-pub-antiga' },
        {
          $set: {
            horarios: {
              domingo: [],
              segunda: [],
              terca: [],
              quarta: [],
              quinta: [],
              sexta: [],
              sabado: [{ abertura: '18:00', fechamento: '23:00' }],
            },
          },
          $unset: {
            endereco: '',
            pausada: '',
            pedidoMinimo: '',
            tempoEstimadoEntregaMinutos: '',
            tempoEstimadoRetiradaMinutos: '',
          },
        },
      );
      expect(
        await lojas.collection.findOne({ slug: 'lanche-pub-antiga' }),
      ).not.toHaveProperty('endereco');
      relogioEm(SABADO_19H30);

      const { loja } = await cardapioDe('lanche-pub-antiga');

      expect(loja).toMatchObject({
        aberta: true,
        ...SEM_ENDERECO,
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
    });
  });

  it('slug fora do formato: VALIDACAO no campo slug', async () => {
    const erro = erroDa(await publico('Fora_Do_Formato'), 400, 'VALIDACAO');

    expect(erro.detalhes.map(({ campo }) => campo)).toContain('slug');
  });

  it('slug sem loja: LOJA_NAO_ENCONTRADA', async () => {
    erroDa(await publico('ninguem-aqui'), 404, 'LOJA_NAO_ENCONTRADA');
  });
});
