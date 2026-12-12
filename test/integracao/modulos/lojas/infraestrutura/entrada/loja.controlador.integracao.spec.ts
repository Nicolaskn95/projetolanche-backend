import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  lojaPainelSchema,
  respostaErroSchema,
  sessaoLojistaSchema,
  type AtualizarDadosLojaEntrada,
  type HorariosSemana,
  type LojaPainel,
} from '../../../../../../src/contratos';
import { lerConfiguracao } from '../../../../../../src/compartilhado/configuracao/configuracao';
import { MODELO_SESSOES } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { MODELO_USUARIOS } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { assinarTokenDeTeste } from '../../../../../apoio/sessao-ativa-de-teste';
import { baixar, imagem } from '../../../../../apoio/imagens-teste';

const SEMANA_VAZIA: HorariosSemana = {
  domingo: [],
  segunda: [],
  terca: [],
  quarta: [],
  quinta: [],
  sexta: [],
  sabado: [],
};

const DADOS: AtualizarDadosLojaEntrada = {
  nome: 'Lanche da Ana Renovado',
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

interface Lojista {
  token: string;
  lojaId: string;
}

describe('rotas do painel da loja (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let ana: Lojista;
  let beto: Lojista;

  async function cadastrar(prefixo: string): Promise<Lojista> {
    const resposta = await request(app.getHttpServer())
      .post('/api/autenticacao/cadastro')
      .send({
        nome: `Dono ${prefixo}`,
        email: `${prefixo}@exemplo.com`,
        senha: 'Senha-forte-123',
        nomeLoja: `Lanche ${prefixo}`,
        slug: `lanche-${prefixo}`,
      })
      .expect(201);
    const sessao = sessaoLojistaSchema.parse(resposta.body);
    return { token: sessao.tokenAcesso, lojaId: sessao.loja.id };
  }

  const obter = (token?: string) => {
    const requisicao = request(app.getHttpServer()).get('/api/painel/loja');
    return token === undefined
      ? requisicao
      : requisicao.set('Authorization', `Bearer ${token}`);
  };
  const atualizar = (caminho: string, token: string, corpo: object) =>
    request(app.getHttpServer())
      .put(`/api/painel/loja/${caminho}`)
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);

  function lojaDa(resposta: request.Response): LojaPainel {
    expect(resposta.status).toBe(200);
    return lojaPainelSchema.parse(resposta.body);
  }

  function erroDa(resposta: request.Response, status: number, codigo: string) {
    expect(resposta.status).toBe(status);
    const erro = respostaErroSchema.parse(resposta.body);
    expect(erro.codigo).toBe(codigo);
    return erro;
  }

  beforeAll(async () => {
    app = await subirAplicacao();
  });

  beforeEach(async () => {
    for (const nome of [MODELO_LOJAS, MODELO_USUARIOS, MODELO_SESSOES]) {
      const modelo = app.get<Model<unknown>>(getModelToken(nome), {
        strict: false,
      });
      await modelo.init();
      await modelo.deleteMany({});
    }
    ana = await cadastrar('ana');
    beto = await cadastrar('beto');
  });

  afterEach(async () => {
    // Não deixa arquivo de teste no MinIO.
    for (const { token } of [ana, beto]) {
      await request(app.getHttpServer())
        .delete('/api/painel/loja/logo')
        .set('Authorization', `Bearer ${token}`);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/painel/loja', () => {
    it('devolve a loja da sessão, recém-criada: cor padrão, sem logo, telefone nem endereço, semana vazia, sem pausa, sem mínimo e sem tempos', async () => {
      expect(lojaDa(await obter(ana.token))).toEqual({
        id: ana.lojaId,
        nome: 'Lanche ana',
        slug: 'lanche-ana',
        logoUrl: null,
        corPrincipal: '#C2410C',
        padraoFundo: 'nenhum',
        estiloCabecalho: 'toldo',
        capaUrl: null,
        telefone: null,
        endereco: null,
        horarios: SEMANA_VAZIA,
        pausada: false,
        prazoAceiteMinutos: 15,
        faixasAceite: { percentualAmarelo: 20, percentualVermelho: 40 },
        modoEntrega: 'bairro',
        pontoLoja: null,
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
    });

    it('loja gravada antes da etapa 2, sem os campos de pausa e regras no documento, sai com os padrões', async () => {
      await app
        .get<Model<unknown>>(getModelToken(MODELO_LOJAS), { strict: false })
        .collection.updateOne(
          { _id: new Types.ObjectId(ana.lojaId) },
          {
            $unset: {
              pausada: '',
              pedidoMinimo: '',
              tempoEstimadoEntregaMinutos: '',
              tempoEstimadoRetiradaMinutos: '',
            },
          },
        );

      expect(lojaDa(await obter(ana.token))).toMatchObject({
        pausada: false,
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
    });

    it('RF35: loja gravada antes do padrão de fundo, sem o campo no documento, sai com nenhum', async () => {
      await app
        .get<Model<unknown>>(getModelToken(MODELO_LOJAS), { strict: false })
        .collection.updateOne(
          { _id: new Types.ObjectId(ana.lojaId) },
          { $unset: { padraoFundo: '' } },
        );

      expect(lojaDa(await obter(ana.token))).toMatchObject({
        padraoFundo: 'nenhum',
      });
    });

    it('RF37: loja gravada antes da rc.3, sem prazo nem faixas no documento, sai com 15 minutos e as faixas padrão', async () => {
      await app
        .get<Model<unknown>>(getModelToken(MODELO_LOJAS), { strict: false })
        .collection.updateOne(
          { _id: new Types.ObjectId(ana.lojaId) },
          { $unset: { prazoAceiteMinutos: '', faixasAceite: '' } },
        );

      expect(lojaDa(await obter(ana.token))).toMatchObject({
        prazoAceiteMinutos: 15,
        faixasAceite: { percentualAmarelo: 20, percentualVermelho: 40 },
      });
    });

    it('responde 401 NAO_AUTENTICADO sem token de acesso', async () => {
      erroDa(await obter(), 401, 'NAO_AUTENTICADO');
    });

    it('responde 403 ACESSO_NEGADO para o Super Admin', async () => {
      const { jwtSegredo } = lerConfiguracao(process.env);
      const token = assinarTokenDeTeste(
        { sub: 'aaaaaaaaaaaaaaaaaaaaaaaa', papel: 'super_admin' },
        { segredo: jwtSegredo, iat: Math.floor(Date.now() / 1000) },
      );

      erroDa(await obter(token), 403, 'ACESSO_NEGADO');
    });

    it('responde 401 NAO_AUTENTICADO, não 500, com token válido de loja que não existe mais', async () => {
      await app
        .get<Model<unknown>>(getModelToken(MODELO_LOJAS), { strict: false })
        .deleteOne({ _id: ana.lojaId });

      const erro = erroDa(await obter(ana.token), 401, 'NAO_AUTENTICADO');
      expect(erro.mensagem).toBe('Entre de novo para continuar.');
      erroDa(
        await atualizar('dados', ana.token, DADOS),
        401,
        'NAO_AUTENTICADO',
      );
      lojaDa(await obter(beto.token));
    });
  });

  describe('PUT /api/painel/loja/dados', () => {
    it('substitui nome, telefone e endereço e devolve a loja inteira, com o mesmo slug', async () => {
      const loja = lojaDa(await atualizar('dados', ana.token, DADOS));

      expect(loja).toEqual({
        ...lojaDa(await obter(ana.token)),
        ...DADOS,
        slug: 'lanche-ana',
      });
      expect(loja.endereco).toEqual(DADOS.endereco);
    });

    it('usa só o tenant do token: tenantId, id e slug no corpo são ignorados', async () => {
      lojaDa(
        await atualizar('dados', ana.token, {
          ...DADOS,
          tenantId: beto.lojaId,
          id: beto.lojaId,
          slug: 'outro-slug',
        }),
      );

      expect(lojaDa(await obter(ana.token))).toMatchObject({
        nome: DADOS.nome,
        slug: 'lanche-ana',
      });
      expect(lojaDa(await obter(beto.token))).toMatchObject({
        nome: 'Lanche beto',
        telefone: null,
        endereco: null,
      });
    });

    it('responde 400 VALIDACAO com o campo do problema', async () => {
      const erro = erroDa(
        await atualizar('dados', ana.token, { ...DADOS, telefone: '123' }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'telefone',
      ]);
    });

    it.each(['123', 'S/N', '1234567890'])(
      'RF23 (B78): número %s é aceito e gravado como veio',
      async (numero) => {
        const loja = lojaDa(
          await atualizar('dados', ana.token, {
            ...DADOS,
            endereco: { ...DADOS.endereco, numero },
          }),
        );

        expect(loja.endereco?.numero).toBe(numero);
      },
    );

    it.each(['12A', 's/n', 'Km 5', '', '12345678901'])(
      'RF23 (B78): número "%s" responde 400 VALIDACAO no campo endereco.numero e não grava',
      async (numero) => {
        const erro = erroDa(
          await atualizar('dados', ana.token, {
            ...DADOS,
            endereco: { ...DADOS.endereco, numero },
          }),
          400,
          'VALIDACAO',
        );

        expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
          'endereco.numero',
        ]);
        expect(lojaDa(await obter(ana.token)).endereco).toBeNull();
      },
    );

    it('RF23 (B78): loja gravada antes da rc.3, com número em texto livre, continua sendo lida', async () => {
      lojaDa(await atualizar('dados', ana.token, DADOS));
      await app
        .get<Model<unknown>>(getModelToken(MODELO_LOJAS), { strict: false })
        .collection.updateOne(
          { _id: new Types.ObjectId(ana.lojaId) },
          { $set: { 'endereco.numero': 'Km 5' } },
        );

      expect(lojaDa(await obter(ana.token)).endereco?.numero).toBe('Km 5');
    });

    it('responde 401 NAO_AUTENTICADO sem token de acesso', async () => {
      erroDa(
        await request(app.getHttpServer())
          .put('/api/painel/loja/dados')
          .send(DADOS),
        401,
        'NAO_AUTENTICADO',
      );
    });
  });

  describe('PUT /api/painel/loja/horarios', () => {
    it('substitui a semana inteira, com faixa que atravessa a meia-noite e loja 24 horas', async () => {
      const horarios: HorariosSemana = {
        ...SEMANA_VAZIA,
        sexta: [
          { abertura: '11:00', fechamento: '14:00' },
          { abertura: '18:00', fechamento: '02:00' },
        ],
        sabado: [{ abertura: '02:00', fechamento: '05:00' }],
        domingo: [
          { abertura: '00:00', fechamento: '12:00' },
          { abertura: '12:00', fechamento: '00:00' },
        ],
      };

      const loja = lojaDa(await atualizar('horarios', ana.token, { horarios }));

      expect(loja.horarios).toEqual(horarios);
      expect(lojaDa(await obter(ana.token)).horarios).toEqual(horarios);
      expect(lojaDa(await obter(beto.token)).horarios).toEqual(SEMANA_VAZIA);
    });

    it('responde 422 HORARIOS_SOBREPOSTOS no mesmo dia, um detalhe por faixa, e não grava', async () => {
      const erro = erroDa(
        await atualizar('horarios', ana.token, {
          horarios: {
            ...SEMANA_VAZIA,
            sexta: [
              { abertura: '11:00', fechamento: '15:00' },
              { abertura: '18:00', fechamento: '22:00' },
              { abertura: '14:00', fechamento: '16:00' },
            ],
          },
        }),
        422,
        'HORARIOS_SOBREPOSTOS',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'horarios.sexta.0',
        'horarios.sexta.2',
      ]);
      expect(lojaDa(await obter(ana.token)).horarios).toEqual(SEMANA_VAZIA);
    });

    it('responde 422 HORARIOS_SOBREPOSTOS com a faixa de sábado que atravessa a meia-noite contra domingo', async () => {
      const erro = erroDa(
        await atualizar('horarios', ana.token, {
          horarios: {
            ...SEMANA_VAZIA,
            sabado: [{ abertura: '20:00', fechamento: '03:00' }],
            domingo: [{ abertura: '02:00', fechamento: '04:00' }],
          },
        }),
        422,
        'HORARIOS_SOBREPOSTOS',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'horarios.domingo.0',
        'horarios.sabado.0',
      ]);
    });

    it('responde 400 VALIDACAO para abertura igual ao fechamento', async () => {
      const erro = erroDa(
        await atualizar('horarios', ana.token, {
          horarios: {
            ...SEMANA_VAZIA,
            sexta: [{ abertura: '18:00', fechamento: '18:00' }],
          },
        }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'horarios.sexta.0.fechamento',
      ]);
    });
  });

  describe('PUT /api/painel/loja/cor-principal', () => {
    it('troca a cor principal e devolve a loja inteira', async () => {
      const loja = lojaDa(
        await atualizar('cor-principal', ana.token, {
          corPrincipal: '#1D4ED8',
        }),
      );

      expect(loja).toEqual({
        ...lojaDa(await obter(ana.token)),
        corPrincipal: '#1D4ED8',
      });
      expect(lojaDa(await obter(beto.token)).corPrincipal).toBe('#C2410C');
    });

    it('responde 400 VALIDACAO para cor fora do formato #RRGGBB', async () => {
      const erro = erroDa(
        await atualizar('cor-principal', ana.token, { corPrincipal: 'azul' }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'corPrincipal',
      ]);
    });
  });

  describe('PUT /api/painel/loja/prazo-aceite (RF37)', () => {
    it('a loja nova começa com 15 minutos; aceita 5 e 60 e não mexe na outra loja', async () => {
      expect(lojaDa(await obter(ana.token)).prazoAceiteMinutos).toBe(15);

      for (const prazoAceiteMinutos of [5, 60]) {
        const loja = lojaDa(
          await atualizar('prazo-aceite', ana.token, { prazoAceiteMinutos }),
        );
        expect(loja.prazoAceiteMinutos).toBe(prazoAceiteMinutos);
      }
      expect(lojaDa(await obter(beto.token)).prazoAceiteMinutos).toBe(15);
    });

    it.each([4, 61, 15.5, undefined])(
      'responde 400 VALIDACAO para o prazo %s',
      async (prazoAceiteMinutos) => {
        const erro = erroDa(
          await atualizar('prazo-aceite', ana.token, { prazoAceiteMinutos }),
          400,
          'VALIDACAO',
        );

        expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
          'prazoAceiteMinutos',
        ]);
      },
    );
  });

  describe('PUT /api/painel/loja/faixas-aceite (item 14)', () => {
    it('a loja nova começa com 20 e 40; aceita 0 e 99 e não mexe na outra loja', async () => {
      expect(lojaDa(await obter(ana.token)).faixasAceite).toEqual({
        percentualAmarelo: 20,
        percentualVermelho: 40,
      });

      const faixasAceite = { percentualAmarelo: 0, percentualVermelho: 99 };
      const loja = lojaDa(
        await atualizar('faixas-aceite', ana.token, { faixasAceite }),
      );

      expect(loja.faixasAceite).toEqual(faixasAceite);
      expect(lojaDa(await obter(ana.token)).faixasAceite).toEqual(faixasAceite);
      expect(lojaDa(await obter(beto.token)).faixasAceite).toEqual({
        percentualAmarelo: 20,
        percentualVermelho: 40,
      });
    });

    it.each([
      [30, 30],
      [50, 40],
      [20, 100],
      [-1, 40],
      [20.5, 40],
    ])(
      'responde 400 VALIDACAO para amarelo %s e vermelho %s',
      async (percentualAmarelo, percentualVermelho) => {
        erroDa(
          await atualizar('faixas-aceite', ana.token, {
            faixasAceite: { percentualAmarelo, percentualVermelho },
          }),
          400,
          'VALIDACAO',
        );
        expect(lojaDa(await obter(ana.token)).faixasAceite).toEqual({
          percentualAmarelo: 20,
          percentualVermelho: 40,
        });
      },
    );
  });

  describe('PUT /api/painel/loja/estilo-cabecalho (RF36)', () => {
    it('troca o estilo e devolve a loja inteira; a outra loja segue em toldo', async () => {
      const loja = lojaDa(
        await atualizar('estilo-cabecalho', ana.token, {
          estiloCabecalho: 'parallax',
        }),
      );

      expect(loja).toEqual({
        ...lojaDa(await obter(ana.token)),
        estiloCabecalho: 'parallax',
      });
      expect(lojaDa(await obter(beto.token)).estiloCabecalho).toBe('toldo');
    });

    it('responde 400 VALIDACAO para estilo fora da lista', async () => {
      const erro = erroDa(
        await atualizar('estilo-cabecalho', ana.token, {
          estiloCabecalho: 'vitrine',
        }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'estiloCabecalho',
      ]);
    });

    it('loja gravada antes do RF36, sem os campos no documento, sai com toldo e sem capa', async () => {
      await app
        .get<Model<unknown>>(getModelToken(MODELO_LOJAS), { strict: false })
        .collection.updateOne(
          { _id: new Types.ObjectId(ana.lojaId) },
          { $unset: { estiloCabecalho: '', capaChave: '' } },
        );

      expect(lojaDa(await obter(ana.token))).toMatchObject({
        estiloCabecalho: 'toldo',
        capaUrl: null,
      });
    });
  });

  describe('capa (RF36, RNF17)', () => {
    const caminho = '/api/painel/loja/capa';
    const enviar = (token: string) =>
      request(app.getHttpServer())
        .put(caminho)
        .set('Authorization', `Bearer ${token}`);
    const remover = (token: string) =>
      request(app.getHttpServer())
        .delete(caminho)
        .set('Authorization', `Bearer ${token}`);
    const capaUrlDe = (resposta: request.Response): string => {
      const { capaUrl } = lojaDa(resposta);
      expect(capaUrl).not.toBeNull();
      return capaUrl as string;
    };

    it('PUT grava o WebP de até 1600 px em <tenantId>/capa/, sem tocar no logo nem na outra loja', async () => {
      const resposta = await enviar(ana.token).attach(
        'arquivo',
        await imagem(2400),
        { filename: 'capa.png', contentType: 'image/png' },
      );

      const capaUrl = capaUrlDe(resposta);
      expect(capaUrl).toContain(`/${ana.lojaId}/capa/`);
      expect(lojaDa(resposta)).toEqual({
        ...lojaDa(await obter(ana.token)),
        capaUrl,
      });
      expect(lojaDa(resposta).logoUrl).toBeNull();
      expect(
        await sharp((await baixar(capaUrl)).conteudo).metadata(),
      ).toMatchObject({ format: 'webp', width: 1600 });
      expect(lojaDa(await obter(beto.token)).capaUrl).toBeNull();
    });

    it('trocar a capa remove o arquivo anterior; DELETE responde 204, apaga o arquivo e repete 204', async () => {
      const primeira = capaUrlDe(
        await enviar(ana.token).attach('arquivo', await imagem(400), 'a.png'),
      );
      const segunda = capaUrlDe(
        await enviar(ana.token).attach('arquivo', await imagem(500), 'b.png'),
      );
      expect((await baixar(primeira)).status).toBe(404);

      const resposta = await remover(ana.token);

      expect(resposta.status).toBe(204);
      expect((await baixar(segunda)).status).toBe(404);
      expect(lojaDa(await obter(ana.token)).capaUrl).toBeNull();
      expect((await remover(ana.token)).status).toBe(204);
    });

    it('sem arquivo: 400 VALIDACAO; GIF: 415 FORMATO_IMAGEM_INVALIDO; sem token: 401', async () => {
      erroDa(await enviar(ana.token).field('nome', 'capa'), 400, 'VALIDACAO');
      erroDa(
        await enviar(ana.token).attach('arquivo', await imagem(100, 'gif'), {
          filename: 'capa.png',
          contentType: 'image/png',
        }),
        415,
        'FORMATO_IMAGEM_INVALIDO',
      );
      erroDa(
        await request(app.getHttpServer()).delete(caminho),
        401,
        'NAO_AUTENTICADO',
      );
      expect(lojaDa(await obter(ana.token)).capaUrl).toBeNull();
    });
  });

  describe('PUT /api/painel/loja/padrao-fundo (RF35)', () => {
    it('troca o padrão de fundo e devolve a loja inteira', async () => {
      const loja = lojaDa(
        await atualizar('padrao-fundo', ana.token, { padraoFundo: 'bolinhas' }),
      );

      expect(loja).toEqual({
        ...lojaDa(await obter(ana.token)),
        padraoFundo: 'bolinhas',
      });
      expect(lojaDa(await obter(beto.token)).padraoFundo).toBe('nenhum');
    });

    it('responde 400 VALIDACAO para valor fora da lista', async () => {
      const erro = erroDa(
        await atualizar('padrao-fundo', ana.token, { padraoFundo: 'espiral' }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'padraoFundo',
      ]);
    });
  });

  describe('PATCH /api/painel/loja/pausada (RF24)', () => {
    const pausar = (token: string, corpo: object) =>
      request(app.getHttpServer())
        .patch('/api/painel/loja/pausada')
        .set('Authorization', `Bearer ${token}`)
        .send(corpo);

    it('pausa e retoma, respondendo 200 com a loja inteira no estado novo', async () => {
      const antes = lojaDa(await obter(ana.token));

      const pausada = lojaDa(await pausar(ana.token, { pausada: true }));

      expect(pausada).toEqual({ ...antes, pausada: true });
      expect(lojaDa(await obter(ana.token)).pausada).toBe(true);

      const retomada = lojaDa(await pausar(ana.token, { pausada: false }));

      expect(retomada).toEqual(antes);
      expect(lojaDa(await obter(ana.token)).pausada).toBe(false);
    });

    it('usa só o tenant do token: tenantId e id no corpo são ignorados', async () => {
      lojaDa(
        await pausar(ana.token, {
          pausada: true,
          tenantId: beto.lojaId,
          id: beto.lojaId,
        }),
      );

      expect(lojaDa(await obter(ana.token)).pausada).toBe(true);
      expect(lojaDa(await obter(beto.token)).pausada).toBe(false);
    });

    it.each([
      ['sem o campo', {}],
      ['com texto no lugar do booleano', { pausada: 'sim' }],
      ['com null', { pausada: null }],
    ])(
      'responde 400 VALIDACAO no campo pausada %s, sem mudar a loja',
      async (_caso, corpo) => {
        const erro = erroDa(await pausar(ana.token, corpo), 400, 'VALIDACAO');

        expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
          'pausada',
        ]);
        expect(lojaDa(await obter(ana.token)).pausada).toBe(false);
      },
    );

    it('responde 401 NAO_AUTENTICADO sem token de acesso', async () => {
      erroDa(
        await request(app.getHttpServer())
          .patch('/api/painel/loja/pausada')
          .send({ pausada: true }),
        401,
        'NAO_AUTENTICADO',
      );
    });
  });

  describe('PUT /api/painel/loja/regras-pedido (RF25)', () => {
    const REGRAS = {
      pedidoMinimo: 2500,
      tempoEstimadoEntregaMinutos: 45,
      tempoEstimadoRetiradaMinutos: 20,
    };

    it('substitui o pedido mínimo e os dois tempos e devolve a loja inteira', async () => {
      const antes = lojaDa(await obter(ana.token));

      const loja = lojaDa(await atualizar('regras-pedido', ana.token, REGRAS));

      expect(loja).toEqual({ ...antes, ...REGRAS });
      expect(lojaDa(await obter(ana.token))).toEqual(loja);
      expect(lojaDa(await obter(beto.token))).toMatchObject({
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
    });

    it('aceita null nos tempos (não informado), zero no mínimo e os limites 1 e 240', async () => {
      lojaDa(await atualizar('regras-pedido', ana.token, REGRAS));

      expect(
        lojaDa(
          await atualizar('regras-pedido', ana.token, {
            pedidoMinimo: 0,
            tempoEstimadoEntregaMinutos: null,
            tempoEstimadoRetiradaMinutos: null,
          }),
        ),
      ).toMatchObject({
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: null,
        tempoEstimadoRetiradaMinutos: null,
      });
      expect(
        lojaDa(
          await atualizar('regras-pedido', ana.token, {
            pedidoMinimo: 1,
            tempoEstimadoEntregaMinutos: 240,
            tempoEstimadoRetiradaMinutos: 1,
          }),
        ),
      ).toMatchObject({
        pedidoMinimo: 1,
        tempoEstimadoEntregaMinutos: 240,
        tempoEstimadoRetiradaMinutos: 1,
      });
    });

    it.each([
      ['tempoEstimadoEntregaMinutos', 0],
      ['tempoEstimadoEntregaMinutos', 241],
      ['tempoEstimadoEntregaMinutos', 30.5],
      ['tempoEstimadoRetiradaMinutos', 0],
      ['tempoEstimadoRetiradaMinutos', 241],
      ['tempoEstimadoRetiradaMinutos', 12.5],
      ['pedidoMinimo', -1],
      ['pedidoMinimo', 10.5],
    ])(
      'responde 400 VALIDACAO no campo %s com %s, sem gravar nada',
      async (campo, valor) => {
        const erro = erroDa(
          await atualizar('regras-pedido', ana.token, {
            ...REGRAS,
            [campo]: valor,
          }),
          400,
          'VALIDACAO',
        );

        expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([campo]);
        expect(lojaDa(await obter(ana.token))).toMatchObject({
          pedidoMinimo: 0,
          tempoEstimadoEntregaMinutos: null,
          tempoEstimadoRetiradaMinutos: null,
        });
      },
    );

    it('não muda nome, telefone, endereço, horários, cor, logo nem pausa', async () => {
      lojaDa(await atualizar('dados', ana.token, DADOS));
      lojaDa(
        await atualizar('horarios', ana.token, {
          horarios: {
            ...SEMANA_VAZIA,
            sexta: [{ abertura: '18:00', fechamento: '02:00' }],
          },
        }),
      );
      lojaDa(
        await atualizar('cor-principal', ana.token, {
          corPrincipal: '#1D4ED8',
        }),
      );
      lojaDa(
        await request(app.getHttpServer())
          .put('/api/painel/loja/logo')
          .set('Authorization', `Bearer ${ana.token}`)
          .attach('arquivo', await imagem(400), 'logo.png'),
      );
      lojaDa(
        await request(app.getHttpServer())
          .patch('/api/painel/loja/pausada')
          .set('Authorization', `Bearer ${ana.token}`)
          .send({ pausada: true }),
      );
      const antes = lojaDa(await obter(ana.token));
      expect(antes.logoUrl).not.toBeNull();

      const loja = lojaDa(await atualizar('regras-pedido', ana.token, REGRAS));

      expect(loja).toEqual({ ...antes, ...REGRAS });
      expect(lojaDa(await obter(ana.token))).toEqual({ ...antes, ...REGRAS });
    });

    it('responde 401 NAO_AUTENTICADO sem token de acesso', async () => {
      erroDa(
        await request(app.getHttpServer())
          .put('/api/painel/loja/regras-pedido')
          .send(REGRAS),
        401,
        'NAO_AUTENTICADO',
      );
    });
  });

  describe('logo (RF12, RNF17)', () => {
    const { armazenamento } = lerConfiguracao(process.env);

    const enviar = (token: string) =>
      request(app.getHttpServer())
        .put('/api/painel/loja/logo')
        .set('Authorization', `Bearer ${token}`);
    const remover = (token?: string) => {
      const requisicao = request(app.getHttpServer()).delete(
        '/api/painel/loja/logo',
      );
      return token === undefined
        ? requisicao
        : requisicao.set('Authorization', `Bearer ${token}`);
    };

    function logoUrlDe(resposta: request.Response): string {
      const { logoUrl } = lojaDa(resposta);
      expect(logoUrl).not.toBeNull();
      return logoUrl as string;
    }

    it('PUT grava o WebP de até 800 px em <tenantId>/logo/<aleatório>.webp; a logoUrl responde 200 no MinIO e sai em GET', async () => {
      const resposta = await enviar(ana.token).attach(
        'arquivo',
        await imagem(1600),
        { filename: 'logo.png', contentType: 'image/png' },
      );

      const logoUrl = logoUrlDe(resposta);
      expect(logoUrl).toMatch(
        new RegExp(
          `^${armazenamento.urlPublica}/${ana.lojaId}/logo/[0-9a-f-]{36}\\.webp$`,
        ),
      );
      expect(lojaDa(resposta)).toEqual({
        ...lojaDa(await obter(ana.token)),
        logoUrl,
      });
      const arquivo = await baixar(logoUrl);
      expect(arquivo.status).toBe(200);
      expect(arquivo.tipo).toBe('image/webp');
      expect(await sharp(arquivo.conteudo).metadata()).toMatchObject({
        format: 'webp',
        width: 800,
        height: 400,
      });
      expect(lojaDa(await obter(beto.token)).logoUrl).toBeNull();
    });

    it.each(['jpeg', 'webp'] as const)(
      'aceita %s e não amplia imagem menor que 800 px',
      async (formato) => {
        const logoUrl = logoUrlDe(
          await enviar(ana.token).attach(
            'arquivo',
            await imagem(300, formato),
            {
              filename: `logo.${formato}`,
              contentType: `image/${formato}`,
            },
          ),
        );

        expect(
          await sharp((await baixar(logoUrl)).conteudo).metadata(),
        ).toMatchObject({ format: 'webp', width: 300 });
      },
    );

    it('trocar o logo gera chave nova e remove o arquivo anterior', async () => {
      const primeira = logoUrlDe(
        await enviar(ana.token).attach('arquivo', await imagem(400), 'a.png'),
      );
      const doBeto = logoUrlDe(
        await enviar(beto.token).attach('arquivo', await imagem(400), 'b.png'),
      );

      const segunda = logoUrlDe(
        await enviar(ana.token).attach('arquivo', await imagem(500), 'c.png'),
      );

      expect(segunda).not.toBe(primeira);
      expect((await baixar(primeira)).status).toBe(404);
      expect((await baixar(segunda)).status).toBe(200);
      expect((await baixar(doBeto)).status).toBe(200);
    });

    it('DELETE responde 204, apaga o arquivo e a loja passa a ter logoUrl null; de novo, 204', async () => {
      const logoUrl = logoUrlDe(
        await enviar(ana.token).attach('arquivo', await imagem(400), 'a.png'),
      );

      const resposta = await remover(ana.token);

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect((await baixar(logoUrl)).status).toBe(404);
      expect(lojaDa(await obter(ana.token)).logoUrl).toBeNull();
      expect((await remover(ana.token)).status).toBe(204);
    });

    it('sem arquivo: 400 VALIDACAO com o campo arquivo', async () => {
      const erro = erroDa(
        await enviar(ana.token).field('nome', 'logo'),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual([
        'arquivo',
      ]);
    });

    it('acima de 10 MB: 413 IMAGEM_MUITO_GRANDE, sem mudar o logo', async () => {
      const grande = Buffer.concat([
        await imagem(400),
        Buffer.alloc(10_485_760),
      ]);

      const erro = erroDa(
        await enviar(ana.token).attach('arquivo', grande, 'grande.png'),
        413,
        'IMAGEM_MUITO_GRANDE',
      );

      expect(erro.mensagem).toBe('A imagem deve ter no máximo 10 MB.');
      expect(lojaDa(await obter(ana.token)).logoUrl).toBeNull();
    });

    it('tipo conferido pelo conteúdo: GIF com nome e cabeçalho de PNG é 415 FORMATO_IMAGEM_INVALIDO', async () => {
      erroDa(
        await enviar(ana.token).attach('arquivo', await imagem(100, 'gif'), {
          filename: 'logo.png',
          contentType: 'image/png',
        }),
        415,
        'FORMATO_IMAGEM_INVALIDO',
      );
      expect(lojaDa(await obter(ana.token)).logoUrl).toBeNull();
    });

    it('PNG corrompido depois da assinatura é 415 FORMATO_IMAGEM_INVALIDO', async () => {
      const corrompido = Buffer.concat([
        (await imagem(100)).subarray(0, 8),
        Buffer.from('nada de imagem aqui'),
      ]);

      erroDa(
        await enviar(ana.token).attach('arquivo', corrompido, 'logo.png'),
        415,
        'FORMATO_IMAGEM_INVALIDO',
      );
    });

    it('responde 401 NAO_AUTENTICADO sem token de acesso, nas duas rotas', async () => {
      erroDa(
        await request(app.getHttpServer())
          .put('/api/painel/loja/logo')
          .attach('arquivo', await imagem(100), 'logo.png'),
        401,
        'NAO_AUTENTICADO',
      );
      erroDa(await remover(), 401, 'NAO_AUTENTICADO');
    });
  });
});
