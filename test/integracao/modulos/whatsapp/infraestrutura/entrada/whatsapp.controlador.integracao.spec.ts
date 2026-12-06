import { Logger, type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { createHash } from 'node:crypto';
import { Types, type Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  conexaoWhatsappSchema,
  inicioConexaoWhatsappSchema,
  respostaErroSchema,
  sessaoLojistaSchema,
  type ConexaoWhatsapp,
  type InicioConexaoWhatsapp,
} from '../../../../../../src/contratos';
import {
  lerConfiguracao,
  type Configuracao,
} from '../../../../../../src/compartilhado/configuracao/configuracao';
import { MODELO_SESSOES } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import { MODELO_USUARIOS } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { PROVEDOR_WHATSAPP } from '../../../../../../src/modulos/whatsapp/aplicacao/portas/provedor-whatsapp.porta';
import { ProvedorWhatsappEvolution } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/provedor-whatsapp.evolution';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { assinarTokenDeTeste } from '../../../../../apoio/sessao-ativa-de-teste';
import { subirMercadoPagoSimulado as subirEvolutionSimulada } from '../../../../../apoio/mercado-pago-simulado';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

type Simulada = Awaited<ReturnType<typeof subirEvolutionSimulada>>;

interface Lojista {
  token: string;
  lojaId: string;
  instancia: string;
}

const TEMPO_LIMITE_TESTE_MS = 100;
const T0 = new Date('2026-11-22T10:00:00.000Z');
const T_QUEDA = new Date('2026-11-21T08:30:00.000Z');

describe('rotas do WhatsApp do painel (aplicação inteira, MongoDB de teste e Evolution API simulada)', () => {
  let app: INestApplication<App>;
  let simulada: Simulada;
  let relogio: RelogioFixo;
  let configuracao: Configuracao;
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
        slug: `lanche-wa-${prefixo}`,
      })
      .expect(201);
    const sessao = sessaoLojistaSchema.parse(resposta.body);
    return {
      token: sessao.tokenAcesso,
      lojaId: sessao.loja.id,
      instancia: `loja-${sessao.loja.id}`,
    };
  }

  const painel = (metodo: 'get' | 'post', caminho: string, token?: string) => {
    const requisicao = request(app.getHttpServer())[metodo](
      `/api/painel/whatsapp${caminho}`,
    );
    return token === undefined
      ? requisicao
      : requisicao.set('Authorization', `Bearer ${token}`);
  };
  const obter = (lojista: Lojista) => painel('get', '', lojista.token);
  const iniciar = (lojista: Lojista) =>
    painel('post', '/conexao', lojista.token);

  const modelo = <T>(nome: string) =>
    app.get<Model<T>>(getModelToken(nome), { strict: false });
  const documentoDaLoja = (lojista: Lojista) =>
    modelo<DocumentoLoja>(MODELO_LOJAS).findById(lojista.lojaId).lean();

  function conexaoDe(resposta: request.Response): ConexaoWhatsapp {
    expect(resposta.status).toBe(200);
    return conexaoWhatsappSchema.parse(resposta.body);
  }

  function inicioDe(resposta: request.Response): InicioConexaoWhatsapp {
    expect(resposta.status).toBe(200);
    return inicioConexaoWhatsappSchema.parse(resposta.body);
  }

  function erroDa(resposta: request.Response, status: number, codigo: string) {
    expect(resposta.status).toBe(status);
    const erro = respostaErroSchema.parse(resposta.body);
    expect(erro.codigo).toBe(codigo);
    return erro;
  }

  function configurarSimuladaPara(instancia: string, codigoQr = '2@qr-1') {
    simulada.responder('POST', '/instance/create', {
      status: 201,
      corpo: { instance: { instanceName: instancia } },
    });
    simulada.responder('POST', `/webhook/set/${instancia}`, {
      status: 201,
      corpo: {},
    });
    simulada.responder('GET', `/instance/connect/${instancia}`, {
      status: 200,
      corpo: { code: codigoQr },
    });
  }

  beforeAll(async () => {
    simulada = await subirEvolutionSimulada();
    relogio = new RelogioFixo(T0);
    const base = lerConfiguracao(process.env);
    configuracao = {
      ...base,
      evolution: { ...base.evolution, url: simulada.url },
    };
    app = await subirAplicacao(configuracao, relogio, [
      [
        PROVEDOR_WHATSAPP,
        new ProvedorWhatsappEvolution(
          configuracao.evolution,
          TEMPO_LIMITE_TESTE_MS,
        ),
      ],
    ]);
  });

  beforeEach(async () => {
    for (const nome of [MODELO_LOJAS, MODELO_USUARIOS, MODELO_SESSOES]) {
      const m = modelo<unknown>(nome);
      await m.init();
      await m.deleteMany({});
    }
    simulada.limpar();
    relogio = new RelogioFixo(T0);
    ana = await cadastrar('ana');
    beto = await cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
    await simulada.fechar();
  });

  describe('GET /api/painel/whatsapp', () => {
    it('loja nova: desconectado com campos nulos, sem chamar a Evolution API', async () => {
      expect(conexaoDe(await obter(ana))).toEqual({
        situacao: 'desconectado',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      });
      expect(simulada.recebidas).toHaveLength(0);
    });

    it('loja existente sem os campos novos ou sem whatsapp responde igual, sem migração', async () => {
      await modelo(MODELO_LOJAS).collection.updateOne(
        { _id: new Types.ObjectId(ana.lojaId) },
        {
          $set: {
            whatsapp: {
              instancia: null,
              situacao: 'desconectado',
              numero: null,
            },
          },
        },
      );
      expect(conexaoDe(await obter(ana))).toEqual({
        situacao: 'desconectado',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      });

      await modelo(MODELO_LOJAS).collection.updateOne(
        { _id: new Types.ObjectId(beto.lojaId) },
        { $unset: { whatsapp: '' } },
      );
      expect(conexaoDe(await obter(beto))).toEqual({
        situacao: 'desconectado',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      });
    });

    it('loja conectada ou que caiu devolve número e datas em ISO UTC', async () => {
      await modelo(MODELO_LOJAS).updateOne(
        { _id: ana.lojaId },
        {
          $set: {
            'whatsapp.situacao': 'conectado',
            'whatsapp.numero': '5511987654321',
            'whatsapp.conectadoEm': T0,
            'whatsapp.caiuEm': null,
          },
        },
      );
      expect(conexaoDe(await obter(ana))).toEqual({
        situacao: 'conectado',
        numero: '5511987654321',
        conectadoEm: T0.toISOString(),
        caiuEm: null,
      });

      await modelo(MODELO_LOJAS).updateOne(
        { _id: beto.lojaId },
        {
          $set: {
            'whatsapp.situacao': 'desconectado',
            'whatsapp.numero': '5511900001111',
            'whatsapp.conectadoEm': null,
            'whatsapp.caiuEm': T_QUEDA,
          },
        },
      );
      expect(conexaoDe(await obter(beto))).toEqual({
        situacao: 'desconectado',
        numero: '5511900001111',
        conectadoEm: null,
        caiuEm: T_QUEDA.toISOString(),
      });
    });
  });

  describe('POST /api/painel/whatsapp/conexao (RF30, RNF04)', () => {
    it('sem instância: grava hash do token antes de configurarWebhook, cria loja-<tenantId>, grava conectando e devolve QR Code', async () => {
      configurarSimuladaPara(ana.instancia, '2@qr-inicial');
      let hashAntesDoWebhook: string | null = null;
      simulada.responder('POST', `/webhook/set/${ana.instancia}`, {
        status: 201,
        corpo: {},
        antes: async () => {
          hashAntesDoWebhook =
            (await documentoDaLoja(ana))?.whatsapp.tokenWebhookHash ?? null;
        },
      });

      const inicio = inicioDe(await iniciar(ana));

      expect(inicio).toEqual({
        conexao: {
          situacao: 'conectando',
          numero: null,
          conectadoEm: null,
          caiuEm: null,
        },
        codigoQr: '2@qr-inicial',
      });
      const caminhos = simulada.recebidas.map(
        (chamada) => `${chamada.metodo} ${chamada.caminho}`,
      );
      expect(caminhos).toEqual([
        'POST /instance/create',
        `POST /webhook/set/${ana.instancia}`,
        `GET /instance/connect/${ana.instancia}`,
      ]);
      const chamadaWebhook = simulada.recebidas[1].corpo as {
        webhook: { url: string };
      };
      const prefixo = `${configuracao.evolution.urlRetorno}/api/webhooks/whatsapp/evolution/`;
      expect(chamadaWebhook.webhook.url.startsWith(prefixo)).toBe(true);
      const tokenNaUrl = chamadaWebhook.webhook.url.slice(prefixo.length);
      expect(tokenNaUrl).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const hashEsperado = createHash('sha256')
        .update(tokenNaUrl)
        .digest('hex');
      expect(hashAntesDoWebhook).toBe(hashEsperado);
      expect((await documentoDaLoja(ana))?.whatsapp).toMatchObject({
        instancia: ana.instancia,
        situacao: 'conectando',
        tokenWebhookHash: hashEsperado,
      });
      expect(conexaoDe(await obter(ana)).situacao).toBe('conectando');
    });

    it('chamar de novo não cria outra instância, troca o token e devolve um QR Code novo', async () => {
      configurarSimuladaPara(ana.instancia, '2@qr-1');
      await iniciar(ana).expect(200);
      const hashAnterior = (await documentoDaLoja(ana))?.whatsapp
        .tokenWebhookHash;

      simulada.limpar();
      configurarSimuladaPara(ana.instancia, '2@qr-2');

      const segundo = inicioDe(await iniciar(ana));

      expect(segundo.codigoQr).toBe('2@qr-2');
      expect(simulada.recebidas.map((c) => `${c.metodo} ${c.caminho}`)).toEqual(
        [
          `POST /webhook/set/${ana.instancia}`,
          `GET /instance/connect/${ana.instancia}`,
        ],
      );
      const hashNovo = (await documentoDaLoja(ana))?.whatsapp.tokenWebhookHash;
      expect(hashNovo).not.toBe(hashAnterior);
    });

    it('loja já conectada: devolve situação com codigoQr null e o servidor simulado não recebe chamada', async () => {
      await modelo(MODELO_LOJAS).updateOne(
        { _id: ana.lojaId },
        {
          $set: {
            'whatsapp.instancia': ana.instancia,
            'whatsapp.situacao': 'conectado',
            'whatsapp.numero': '5511987654321',
            'whatsapp.conectadoEm': T0,
            'whatsapp.caiuEm': null,
            'whatsapp.tokenWebhookHash': 'hash-preservado',
            'whatsapp.atualizadoEm': T0,
          },
        },
      );

      const inicio = inicioDe(await iniciar(ana));

      expect(inicio).toEqual({
        conexao: {
          situacao: 'conectado',
          numero: '5511987654321',
          conectadoEm: T0.toISOString(),
          caiuEm: null,
        },
        codigoQr: null,
      });
      expect(simulada.recebidas).toHaveLength(0);
      expect((await documentoDaLoja(ana))?.whatsapp.tokenWebhookHash).toBe(
        'hash-preservado',
      );
    });

    it('InstanciaInexistente em configurarWebhook recria a instância uma vez e segue', async () => {
      await modelo(MODELO_LOJAS).updateOne(
        { _id: ana.lojaId },
        { $set: { 'whatsapp.instancia': ana.instancia } },
      );
      let tentativasWebhook = 0;
      simulada.responder('POST', `/webhook/set/${ana.instancia}`, {
        status: 404,
        antes: () => {
          tentativasWebhook += 1;
          if (tentativasWebhook === 1) {
            simulada.responder('POST', `/webhook/set/${ana.instancia}`, {
              status: 201,
              corpo: {},
            });
          }
          return Promise.resolve();
        },
      });
      simulada.responder('POST', '/instance/create', {
        status: 201,
        corpo: { instance: { instanceName: ana.instancia } },
      });
      simulada.responder('GET', `/instance/connect/${ana.instancia}`, {
        status: 200,
        corpo: { code: '2@qr-recriado' },
      });

      const inicio = inicioDe(await iniciar(ana));

      expect(inicio.codigoQr).toBe('2@qr-recriado');
      expect(simulada.recebidas.map((c) => `${c.metodo} ${c.caminho}`)).toEqual(
        [
          `POST /webhook/set/${ana.instancia}`,
          'POST /instance/create',
          `POST /webhook/set/${ana.instancia}`,
          `GET /instance/connect/${ana.instancia}`,
        ],
      );
    });

    it('ja_conectada em gerarQrCode consulta conexão, grava conectado e devolve codigoQr null', async () => {
      await modelo(MODELO_LOJAS).updateOne(
        { _id: ana.lojaId },
        {
          $set: {
            'whatsapp.instancia': ana.instancia,
            'whatsapp.situacao': 'conectando',
            'whatsapp.caiuEm': T_QUEDA,
            'whatsapp.atualizadoEm': T0,
          },
        },
      );
      simulada.responder('POST', `/webhook/set/${ana.instancia}`, {
        status: 201,
        corpo: {},
      });
      simulada.responder('GET', `/instance/connect/${ana.instancia}`, {
        status: 200,
        corpo: { instance: { state: 'open' } },
      });
      simulada.responder('GET', `/instance/connectionState/${ana.instancia}`, {
        status: 200,
        corpo: { instance: { state: 'open' } },
      });
      simulada.responder(
        'GET',
        `/instance/fetchInstances?instanceName=${encodeURIComponent(ana.instancia)}`,
        {
          status: 200,
          corpo: [{ ownerJid: '5511966665555@s.whatsapp.net' }],
        },
      );

      const inicio = inicioDe(await iniciar(ana));

      expect(inicio).toEqual({
        conexao: {
          situacao: 'conectado',
          numero: '5511966665555',
          conectadoEm: T0.toISOString(),
          caiuEm: null,
        },
        codigoQr: null,
      });
      expect(conexaoDe(await obter(ana))).toEqual(inicio.conexao);
    });

    it.each([
      ['fora do ar (503)', { status: 503 }],
      [
        'lento (tempo limite)',
        { status: 200, esperaMs: TEMPO_LIMITE_TESTE_MS + 100 },
      ],
    ])(
      'WHATSAPP_INDISPONIVEL com simulado %s: situação gravada não muda e token/QR não vazam em log nem erro',
      async (_caso, respostaSimulada) => {
        const registro = new RegistroFalso();
        Logger.overrideLogger(registro);
        try {
          configurarSimuladaPara(ana.instancia, '2@qr-secreto-nao-logar');
          simulada.responder(
            'GET',
            `/instance/connect/${ana.instancia}`,
            respostaSimulada,
          );

          const erro = erroDa(await iniciar(ana), 503, 'WHATSAPP_INDISPONIVEL');

          expect(erro.mensagem).toBe(
            'Não foi possível falar com o WhatsApp agora. Tente de novo em instantes.',
          );
          expect(conexaoDe(await obter(ana))).toEqual({
            situacao: 'desconectado',
            numero: null,
            conectadoEm: null,
            caiuEm: null,
          });
          const chamadaWebhook = simulada.recebidas.find((c) =>
            c.caminho.startsWith('/webhook/set/'),
          )?.corpo as { webhook: { url: string } } | undefined;
          const tokenUrl = chamadaWebhook?.webhook.url.split('/').at(-1) ?? '';
          const tudoRegistrado = [
            JSON.stringify(erro),
            ...registro.avisos,
            ...registro.erros,
          ].join('\n');
          expect(tokenUrl).toMatch(/^[A-Za-z0-9_-]{43}$/);
          expect(tudoRegistrado).not.toContain(tokenUrl);
          expect(tudoRegistrado).not.toContain('2@qr-secreto-nao-logar');
        } finally {
          Logger.overrideLogger(false);
        }
      },
    );

    it('isolamento (RNF14): iniciar conexão da loja A não altera a loja B', async () => {
      configurarSimuladaPara(ana.instancia, '2@qr-ana');
      await iniciar(ana).expect(200);

      expect(conexaoDe(await obter(beto))).toEqual({
        situacao: 'desconectado',
        numero: null,
        conectadoEm: null,
        caiuEm: null,
      });
      expect((await documentoDaLoja(beto))?.whatsapp).toMatchObject({
        instancia: null,
        situacao: 'desconectado',
        tokenWebhookHash: null,
      });
    });
  });

  describe('acesso', () => {
    const rotas = [
      ['get', ''],
      ['post', '/conexao'],
    ] as const;

    it.each(rotas)(
      '%s %s: 401 NAO_AUTENTICADO sem token de acesso',
      async (metodo, caminho) => {
        erroDa(await painel(metodo, caminho), 401, 'NAO_AUTENTICADO');
      },
    );

    it.each(rotas)(
      '%s %s: 403 ACESSO_NEGADO para o Super Admin',
      async (metodo, caminho) => {
        const token = assinarTokenDeTeste(
          { sub: 'aaaaaaaaaaaaaaaaaaaaaaaa', papel: 'super_admin' },
          {
            segredo: configuracao.jwtSegredo,
            iat: Math.floor(T0.getTime() / 1000),
          },
        );

        erroDa(await painel(metodo, caminho, token), 403, 'ACESSO_NEGADO');
      },
    );

    it.each(rotas)(
      '%s %s: 401 NAO_AUTENTICADO quando a loja do token não existe mais',
      async (metodo, caminho) => {
        await modelo(MODELO_LOJAS).deleteOne({ _id: ana.lojaId });

        erroDa(
          await painel(metodo, caminho, ana.token),
          401,
          'NAO_AUTENTICADO',
        );
      },
    );
  });
});
