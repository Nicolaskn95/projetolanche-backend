import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  configuracaoEntregaSchema,
  lojaPainelSchema,
  cardapioPublicoSchema,
  type ConfiguracaoEntrega,
  type FaixaDistancia,
  type LojaPainel,
} from '../../../../../../src/contratos';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { MODELO_ZONAS_ENTREGA } from '../../../../../../src/modulos/entregas/infraestrutura/saida/zonas-entrega.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';

const PONTO = { latitude: -23.5614, longitude: -46.6559 };
const FAIXAS: FaixaDistancia[] = [
  { tetoMetros: 1000, taxa: 300 },
  { tetoMetros: 2500, taxa: 500 },
];
const ENDERECO = {
  cep: '01310100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  complemento: null,
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};
const DADOS = { nome: 'Lanche', telefone: '11987654321', endereco: ENDERECO };

describe('configuração da entrega por raio (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let entrega: ReturnType<typeof clientePainel>;
  let loja: ReturnType<typeof clientePainel>;
  let lojas: Model<Record<string, unknown>>;
  let ana: string;
  let beto: string;

  async function configuracao(token: string): Promise<ConfiguracaoEntrega> {
    const resposta = await entrega.chamar('get', '/configuracao', token);
    expect(resposta.status).toBe(200);
    return configuracaoEntregaSchema.parse(resposta.body);
  }

  const salvarFaixas = (token: string, faixas: unknown) =>
    entrega.chamar('put', '/faixas', token, { faixas });
  const definirModo = (token: string, modoEntrega: string) =>
    entrega.chamar('put', '/modo', token, { modoEntrega });
  const salvarDados = (token: string, corpo: object) =>
    loja.chamar('put', '/dados', token, corpo);

  async function painelDe(token: string): Promise<LojaPainel> {
    const resposta = await loja.chamar('get', '', token);
    return lojaPainelSchema.parse(resposta.body);
  }

  async function ativarRaio(token: string): Promise<void> {
    await salvarDados(token, { ...DADOS, pontoLoja: PONTO }).expect(200);
    await salvarFaixas(token, FAIXAS).expect(200);
    await definirModo(token, 'raio').expect(200);
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    entrega = clientePainel(app, '/api/painel/entrega');
    loja = clientePainel(app, '/api/painel/loja');
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
  });

  beforeEach(async () => {
    await entrega.limpar(MODELO_ZONAS_ENTREGA);
    ana = await entrega.cadastrar('ana');
    beto = await entrega.cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
  });

  it('documento antigo, sem os campos novos, é lido como bairro, sem ponto e sem faixas', async () => {
    await lojas.collection.updateMany(
      {},
      { $unset: { modoEntrega: '', pontoLoja: '', faixasDistancia: '' } },
    );

    expect(await configuracao(ana)).toEqual({
      modoEntrega: 'bairro',
      pontoLoja: null,
      faixas: [],
      raioMetros: null,
    });
    const painel = await painelDe(ana);
    expect(painel.modoEntrega).toBe('bairro');
    expect(painel.pontoLoja).toBeNull();
  });

  it('salvar faixas e ler o raio (teto da última), com o modo bairro ativo', async () => {
    const resposta = await salvarFaixas(ana, FAIXAS);

    expect(resposta.status).toBe(200);
    expect(configuracaoEntregaSchema.parse(resposta.body)).toEqual({
      modoEntrega: 'bairro',
      pontoLoja: null,
      faixas: FAIXAS,
      raioMetros: 2500,
    });
    expect(await configuracao(ana)).toMatchObject({ raioMetros: 2500 });
  });

  it.each([
    ['lista vazia', []],
    ['fora de ordem', [FAIXAS[1], FAIXAS[0]]],
    ['teto repetido', [FAIXAS[0], FAIXAS[0]]],
    ['teto fora do passo de 100 m', [{ tetoMetros: 150, taxa: 0 }]],
    ['mais de 50 km', [{ tetoMetros: 50_100, taxa: 0 }]],
  ])('faixas inválidas (%s): VALIDACAO, nada gravado', async (_n, faixas) => {
    await salvarFaixas(ana, FAIXAS).expect(200);

    erroDa(await salvarFaixas(ana, faixas), 400, 'VALIDACAO');

    expect((await configuracao(ana)).faixas).toEqual(FAIXAS);
  });

  it('ativar o raio sem ponto e sem faixa: 422 com dois detalhes', async () => {
    const erro = erroDa(
      await definirModo(ana, 'raio'),
      422,
      'MODO_RAIO_INCOMPLETO',
    );

    expect(erro.detalhes.map((d) => d.campo)).toEqual(['pontoLoja', 'faixas']);
    expect((await configuracao(ana)).modoEntrega).toBe('bairro');
  });

  it('ativar o raio com tudo: 200, e voltar a bairro e a raio mantém ponto, faixas e zonas (p14)', async () => {
    const zona = await request(app.getHttpServer())
      .post('/api/painel/zonas-entrega')
      .set('Authorization', `Bearer ${ana}`)
      .send({ cidade: 'Santos', bairro: 'Centro', taxa: 500 })
      .expect(201);
    await ativarRaio(ana);
    expect((await configuracao(ana)).modoEntrega).toBe('raio');

    const bairro = await definirModo(ana, 'bairro');
    expect(configuracaoEntregaSchema.parse(bairro.body)).toEqual({
      modoEntrega: 'bairro',
      pontoLoja: PONTO,
      faixas: FAIXAS,
      raioMetros: 2500,
    });
    const raio = await definirModo(ana, 'raio');
    expect(raio.status).toBe(200);
    expect((await configuracao(ana)).faixas).toEqual(FAIXAS);
    const zonas = await request(app.getHttpServer())
      .get('/api/painel/zonas-entrega')
      .set('Authorization', `Bearer ${ana}`);
    expect(zonas.body).toEqual({ zonas: [zona.body] });
  });

  it('pedir o modo já ativo devolve 200 sem mudar nada', async () => {
    const resposta = await definirModo(ana, 'bairro');
    expect(resposta.status).toBe(200);
  });

  it('modo desconhecido: VALIDACAO', async () => {
    erroDa(await definirModo(ana, 'drone'), 400, 'VALIDACAO');
  });

  describe('endereço da loja e o Ponto (p12, S6-3)', () => {
    const OUTRO = { ...ENDERECO, numero: '2000' };

    it('no modo raio, endereço mudado sem ponto: 422 e o documento igual ao anterior', async () => {
      await ativarRaio(ana);
      const antes = await lojas.findOne({ slug: 'lanche-ana' }).lean();

      const resposta = await salvarDados(ana, {
        ...DADOS,
        nome: 'Outro nome',
        endereco: OUTRO,
      });

      const erro = erroDa(resposta, 422, 'PONTO_LOJA_OBRIGATORIO');
      expect(erro.detalhes.map((d) => d.campo)).toEqual(['pontoLoja']);
      expect(await lojas.findOne({ slug: 'lanche-ana' }).lean()).toEqual(antes);
    });

    it('no modo raio, endereço mudado com ponto novo: grava os dois', async () => {
      await ativarRaio(ana);
      const novo = { latitude: -23.57, longitude: -46.66 };

      const resposta = await salvarDados(ana, {
        ...DADOS,
        endereco: OUTRO,
        pontoLoja: novo,
      });

      expect(resposta.status).toBe(200);
      const painel = lojaPainelSchema.parse(resposta.body);
      expect(painel.endereco?.numero).toBe('2000');
      expect(painel.pontoLoja).toEqual(novo);
    });

    it('no modo raio, endereço igual sem ponto (só complemento muda): mantém o ponto', async () => {
      await ativarRaio(ana);

      const resposta = await salvarDados(ana, {
        ...DADOS,
        endereco: { ...ENDERECO, complemento: 'Sala 4' },
      });

      expect(resposta.status).toBe(200);
      expect(lojaPainelSchema.parse(resposta.body).pontoLoja).toEqual(PONTO);
    });

    it('no modo bairro, endereço mudado sem ponto: grava e o ponto vira null', async () => {
      await salvarDados(ana, { ...DADOS, pontoLoja: PONTO }).expect(200);

      const resposta = await salvarDados(ana, { ...DADOS, endereco: OUTRO });

      expect(resposta.status).toBe(200);
      const painel = lojaPainelSchema.parse(resposta.body);
      expect(painel.endereco?.numero).toBe('2000');
      expect(painel.pontoLoja).toBeNull();
    });
  });

  describe('rotas públicas do modo bairro com a loja no raio (p14)', () => {
    const publicas = (slug: string) => [
      `/api/publico/lojas/${slug}/entrega/bairros`,
      `/api/publico/lojas/${slug}/entrega/cep/11010000`,
    ];

    it('respondem 409 MODO_ENTREGA_DIFERENTE; a outra loja, no bairro, segue normal', async () => {
      await ativarRaio(ana);

      for (const caminho of publicas('lanche-ana')) {
        erroDa(
          await request(app.getHttpServer()).get(caminho),
          409,
          'MODO_ENTREGA_DIFERENTE',
        );
      }
      const beta = await request(app.getHttpServer()).get(
        publicas('lanche-beto')[0],
      );
      expect(beta.status).toBe(200);
    });

    it('o cardápio público devolve modoEntrega e nunca o ponto da loja', async () => {
      await ativarRaio(ana);

      const resposta = await request(app.getHttpServer()).get(
        '/api/publico/lojas/lanche-ana/cardapio',
      );

      expect(resposta.status).toBe(200);
      expect(
        cardapioPublicoSchema.parse(resposta.body).loja,
      ).not.toHaveProperty('pontoLoja');
      expect(cardapioPublicoSchema.parse(resposta.body).loja.modoEntrega).toBe(
        'raio',
      );
    });
  });

  describe('isolamento entre lojas (RNF01)', () => {
    it('faixas, modo e ponto de uma loja nunca aparecem nem mudam na outra', async () => {
      await ativarRaio(ana);

      expect(await configuracao(beto)).toEqual({
        modoEntrega: 'bairro',
        pontoLoja: null,
        faixas: [],
        raioMetros: null,
      });
      await salvarFaixas(beto, [{ tetoMetros: 500, taxa: 0 }]).expect(200);
      expect((await configuracao(ana)).faixas).toEqual(FAIXAS);
    });

    it('o corpo não escolhe a loja: tenantId enviado é recusado ou ignorado', async () => {
      const lojaBeto = await lojas.findOne({ slug: 'lanche-beto' }).lean();
      await salvarFaixas(ana, FAIXAS).expect(200);
      await entrega
        .chamar('put', '/faixas', ana, {
          faixas: [{ tetoMetros: 700, taxa: 0 }],
          tenantId: String(lojaBeto?._id),
        })
        .then(() => undefined);
      expect((await configuracao(beto)).faixas).toEqual([]);
    });
  });

  it('sem sessão, as três rotas respondem 401', async () => {
    for (const [metodo, caminho] of [
      ['get', '/configuracao'],
      ['put', '/faixas'],
      ['put', '/modo'],
    ] as const) {
      const resposta = await entrega.chamar(metodo, caminho);
      expect(resposta.status).toBe(401);
    }
  });

  it('token de loja que não existe mais: NAO_AUTENTICADO', async () => {
    await lojas.deleteOne({
      _id: new Types.ObjectId(String(await idDe('lanche-ana'))),
    });
    erroDa(
      await entrega.chamar('get', '/configuracao', ana),
      401,
      'NAO_AUTENTICADO',
    );
  });

  async function idDe(slug: string): Promise<unknown> {
    return (await lojas.findOne({ slug }).lean())?._id;
  }
});
