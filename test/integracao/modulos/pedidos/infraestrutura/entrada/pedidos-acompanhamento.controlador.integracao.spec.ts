import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  pedidoPublicoSchema,
  type PedidoPublico,
} from '../../../../../../src/contratos';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import {
  NOTIFICADOR_PEDIDOS,
  type NotificadorPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/notificador-pedidos.porta';
import {
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const CRIADO_EM = new Date('2026-11-20T22:00:00.000Z');
const AGORA = new Date('2026-11-20T22:05:00.000Z');
const PREVISAO = new Date('2026-11-20T22:45:00.000Z');
const TOKEN = 'Ab_-'.repeat(10) + 'xyz';
const ANA = 'lanche-acp-ana';
const BETO = 'lanche-acp-beto';
const MENSAGEM_CLIENTE =
  'O pedido já foi confirmado pela loja. Para cancelar, fale com a loja.';

describe('acompanhamento e cancelamento pelo cliente (aplicação inteira, MongoDB e Redis de teste)', () => {
  let app: INestApplication<App>;
  let pedidos: Model<DocumentoPedido>;
  let repositorio: RepositorioPedidos;
  let aviso: jest.SpyInstance<
    void,
    Parameters<NotificadorPedidos['pedidoRecebido']>
  >;
  let ana: TenantId;

  const caminho = (slug: string, token: string) =>
    `/api/publico/lojas/${slug}/pedidos/${token}`;
  const obter = (slug = ANA, token = TOKEN) =>
    request(app.getHttpServer()).get(caminho(slug, token));
  const cancelar = (slug = ANA, token = TOKEN) =>
    request(app.getHttpServer()).post(`${caminho(slug, token)}/cancelamento`);

  function respondido(resposta: request.Response): PedidoPublico {
    expect(resposta.status).toBe(200);
    return pedidoPublicoSchema.parse(resposta.body);
  }

  async function gravado(campos: Partial<Pedido> = {}): Promise<Pedido> {
    const {
      id: _id,
      criadoEm: _criadoEm,
      ...pedido
    } = pedidoDeTeste({
      clienteId: 'cccccccccccccccccccccccc',
      itens: [
        {
          produtoId: 'dddddddddddddddddddddddd',
          nome: 'X-Burger',
          precoUnitario: 1500,
          quantidade: 1,
          observacao: null,
          opcoes: [],
          total: 1500,
        },
      ],
      tokenAcompanhamento: TOKEN,
      historicoStatus: [{ status: 'novo', em: CRIADO_EM }],
      ...campos,
    });
    return repositorio.inserir(ana, pedido);
  }

  async function tenantDe(slug: string): Promise<TenantId> {
    const loja = await app
      .get<Model<DocumentoLoja>>(getModelToken(MODELO_LOJAS), { strict: false })
      .findOne({ slug })
      .orFail();
    return tenantIdDe(loja._id.toHexString());
  }

  beforeAll(async () => {
    app = await subirAplicacao({}, new RelogioFixo(AGORA));
    const painel = clientePainel(app);
    await painel.limpar(MODELO_PEDIDOS);
    await painel.cadastrar('acp-ana');
    await painel.cadastrar('acp-beto');
    ana = await tenantDe(ANA);
    pedidos = app.get(getModelToken(MODELO_PEDIDOS), { strict: false });
    repositorio = app.get(REPOSITORIO_PEDIDOS, { strict: false });
    aviso = jest.spyOn(
      app.get<NotificadorPedidos>(NOTIFICADOR_PEDIDOS, { strict: false }),
      'pedidoAtualizado',
    );
  });

  beforeEach(async () => {
    await pedidos.deleteMany({});
    aviso.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/publico/lojas/:slug/pedidos/:tokenAcompanhamento', () => {
    it('RF17 e RNF08: status, itens, total e previsão, sem dados pessoais do cliente', async () => {
      await gravado({
        tipo: 'delivery',
        endereco: {
          cep: '11010000',
          logradouro: 'Rua XV de Novembro',
          numero: '10',
          complemento: null,
          pontoReferencia: null,
          bairro: 'Centro',
          cidade: 'Santos',
          uf: 'SP',
        },
      });

      const resposta = await obter();

      expect(respondido(resposta)).toEqual({
        numero: 12,
        status: 'novo',
        tipo: 'delivery',
        tokenAcompanhamento: TOKEN,
        itens: [expect.objectContaining({ nome: 'X-Burger', total: 1500 })],
        total: 1500,
        motivoCancelamento: null,
        previsaoEm: null,
        podeCancelar: true,
        pix: null,
      });
      const texto = JSON.stringify(resposta.body);
      for (const pessoal of ['Carla', '13999990000', 'Rua XV', 'cliente']) {
        expect(texto).not.toContain(pessoal);
      }
    });

    it('contrato "Sem cache": a resposta vem com Cache-Control no-store', async () => {
      await gravado();

      const resposta = await obter();

      expect(resposta.status).toBe(200);
      expect(resposta.headers['cache-control']).toBe('no-store');
    });

    it('E2-2: depois da confirmação (direto no banco), a previsão gravada e podeCancelar false', async () => {
      await gravado();
      await pedidos.updateOne(
        {},
        { $set: { status: 'confirmado', previsaoEm: PREVISAO } },
      );

      expect(respondido(await obter())).toMatchObject({
        status: 'confirmado',
        previsaoEm: PREVISAO.toISOString(),
        podeCancelar: false,
      });
    });

    it('RNF14: o token de outra loja responde 404 PEDIDO_NAO_ENCONTRADO', async () => {
      await gravado();

      const erro = erroDa(await obter(BETO), 404, 'PEDIDO_NAO_ENCONTRADO');
      expect(erro).toEqual({
        codigo: 'PEDIDO_NAO_ENCONTRADO',
        mensagem: 'Pedido não encontrado.',
        detalhes: [],
      });
    });

    it('token inexistente: 404 PEDIDO_NAO_ENCONTRADO', async () => {
      erroDa(await obter(ANA, 'Z'.repeat(43)), 404, 'PEDIDO_NAO_ENCONTRADO');
    });

    it('token fora do formato: 400 VALIDACAO no campo do token', async () => {
      const erro = erroDa(await obter(ANA, 'curto'), 400, 'VALIDACAO');
      expect(erro.detalhes).toEqual([
        {
          campo: 'tokenAcompanhamento',
          mensagem: 'Link de acompanhamento inválido.',
        },
      ]);
    });

    it('slug sem loja: 404 LOJA_NAO_ENCONTRADA', async () => {
      erroDa(await obter('lanche-sem-loja'), 404, 'LOJA_NAO_ENCONTRADA');
    });
  });

  describe('POST /api/publico/lojas/:slug/pedidos/:tokenAcompanhamento/cancelamento', () => {
    it('RF19: no novo grava cancelado, o registro com data e hora e o motivo fixo; avisa uma vez', async () => {
      const pedido = await gravado();

      expect(respondido(await cancelar())).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'Cancelado pelo cliente.',
        podeCancelar: false,
      });
      const documento = await pedidos.findOne({}).lean().orFail();
      expect(documento).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'Cancelado pelo cliente.',
        historicoStatus: [
          { status: 'novo', em: CRIADO_EM },
          { status: 'cancelado', em: AGORA },
        ],
      });
      expect(aviso).toHaveBeenCalledTimes(1);
      expect(aviso.mock.calls[0][1]).toMatchObject({
        id: pedido.id,
        status: 'cancelado',
      });
    });

    it('RF19: em confirmado responde 422 TRANSICAO_STATUS_INVALIDA para falar com a loja, sem gravar nem avisar', async () => {
      await gravado({ status: 'confirmado' });

      const erro = erroDa(await cancelar(), 422, 'TRANSICAO_STATUS_INVALIDA');
      expect(erro.mensagem).toBe(MENSAGEM_CLIENTE);
      expect(await pedidos.findOne({}).lean().orFail()).toMatchObject({
        status: 'confirmado',
        historicoStatus: [{ status: 'novo' }],
      });
      expect(aviso).not.toHaveBeenCalled();
    });

    it('RF19: o segundo cancelamento responde 422 TRANSICAO_STATUS_INVALIDA e não repete o registro nem o aviso', async () => {
      await gravado();
      respondido(await cancelar());

      const erro = erroDa(await cancelar(), 422, 'TRANSICAO_STATUS_INVALIDA');
      expect(erro.mensagem).toBe(MENSAGEM_CLIENTE);
      const documento = await pedidos.findOne({}).lean().orFail();
      expect(documento.historicoStatus).toHaveLength(2);
      expect(aviso).toHaveBeenCalledTimes(1);
    });

    it('RNF14: o token de outra loja responde 404 PEDIDO_NAO_ENCONTRADO e o pedido não muda', async () => {
      await gravado();

      erroDa(await cancelar(BETO), 404, 'PEDIDO_NAO_ENCONTRADO');
      expect((await pedidos.findOne({}).lean().orFail()).status).toBe('novo');
    });

    it('token fora do formato: 400 VALIDACAO; slug sem loja: 404 LOJA_NAO_ENCONTRADA', async () => {
      erroDa(await cancelar(ANA, 'curto'), 400, 'VALIDACAO');
      erroDa(await cancelar('lanche-sem-loja'), 404, 'LOJA_NAO_ENCONTRADA');
    });
  });
});
