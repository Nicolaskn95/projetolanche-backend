import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type request from 'supertest';
import type { App } from 'supertest/types';

import {
  entregadorSchema,
  listaCanceladosAutomaticamenteSchema,
  listaEstornosPixSchema,
  listaPedidosPainelSchema,
  pedidoPainelSchema,
  type PedidoPainel,
  type StatusPedido,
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
import {
  REPOSITORIO_PAGAMENTOS,
  type RepositorioPagamentos,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import {
  MODELO_PAGAMENTOS,
  type DocumentoPagamento,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/pagamentos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

/** 19:05 de 20/11 em São Paulo; o dia lá começou às 03:00 UTC. */
const AGORA = new Date('2026-11-20T22:05:00.000Z');
const CRIADO_EM = new Date('2026-11-20T22:00:00.000Z');
const ENDERECO = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
} as const;

describe('pedidos no painel (aplicação inteira, MongoDB e Redis de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let pedidos: Model<DocumentoPedido>;
  let repositorio: RepositorioPedidos;
  let aviso: jest.SpyInstance<
    void,
    Parameters<NotificadorPedidos['pedidoRecebido']>
  >;
  let tokenAna: string;
  let tokenBeto: string;
  let ana: TenantId;
  let numero = 0;

  const status = (id: string, destino: string, token = tokenAna) =>
    painel.chamar('post', `/${id}/status`, token, { status: destino });
  const recusar = (id: string, motivo: unknown, token = tokenAna) =>
    painel.chamar('post', `/${id}/recusa`, token, { motivo });
  const cancelar = (id: string, motivo: unknown, token = tokenAna) =>
    painel.chamar('post', `/${id}/cancelamento`, token, { motivo });

  function respondido(resposta: request.Response): PedidoPainel {
    expect(resposta.status).toBe(200);
    return pedidoPainelSchema.parse(resposta.body);
  }

  async function listar(token = tokenAna): Promise<PedidoPainel[]> {
    const resposta = await painel.chamar('get', '', token);
    expect(resposta.status).toBe(200);
    return listaPedidosPainelSchema.parse(resposta.body).pedidos;
  }

  async function gravado(
    campos: Partial<Pedido> = {},
    tenantId = ana,
  ): Promise<Pedido> {
    numero += 1;
    const {
      id: _id,
      criadoEm: _criadoEm,
      ...pedido
    } = pedidoDeTeste({
      numero,
      clienteId: 'cccccccccccccccccccccccc',
      itens: [
        {
          produtoId: 'dddddddddddddddddddddddd',
          nome: 'X-Burger',
          precoUnitario: 1500,
          quantidade: 1,
          observacao: 'sem cebola',
          opcoes: [],
          total: 1500,
        },
      ],
      tokenAcompanhamento: String(numero).padStart(43, 'T'),
      chaveIdempotencia: `7c9e6679-7425-40de-944b-e07fc1f9${String(numero).padStart(4, '0')}`,
      historicoStatus: [{ status: 'novo', em: CRIADO_EM }],
      ...campos,
    });
    return repositorio.inserir(tenantId, pedido);
  }

  async function documento(id: string) {
    return pedidos.findById(id).lean().orFail();
  }

  async function definirTempos(
    entrega: number | null,
    retirada: number | null,
  ): Promise<void> {
    const resposta = await clientePainel(app, '/api/painel/loja').chamar(
      'put',
      '/regras-pedido',
      tokenAna,
      {
        pedidoMinimo: 0,
        tempoEstimadoEntregaMinutos: entrega,
        tempoEstimadoRetiradaMinutos: retirada,
      },
    );
    expect(resposta.status).toBe(200);
  }

  beforeAll(async () => {
    app = await subirAplicacao({}, new RelogioFixo(AGORA));
    painel = clientePainel(app, '/api/painel/pedidos');
    await painel.limpar(MODELO_PEDIDOS);
    tokenAna = await painel.cadastrar('kbn-ana');
    tokenBeto = await painel.cadastrar('kbn-beto');
    const loja = await app
      .get<Model<DocumentoLoja>>(getModelToken(MODELO_LOJAS), { strict: false })
      .findOne({ slug: 'lanche-kbn-ana' })
      .orFail();
    ana = tenantIdDe(loja._id.toHexString());
    pedidos = app.get(getModelToken(MODELO_PEDIDOS), { strict: false });
    repositorio = app.get(REPOSITORIO_PEDIDOS, { strict: false });
    aviso = jest.spyOn(
      app.get<NotificadorPedidos>(NOTIFICADOR_PEDIDOS, { strict: false }),
      'pedidoAtualizado',
    );
  });

  beforeEach(async () => {
    await pedidos.deleteMany({});
    await definirTempos(40, 15);
    aviso.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/painel/pedidos/:pedidoId/status', () => {
    it('RF09: o caminho completo de um Delivery, com o histórico datado e um aviso por mudança', async () => {
      const pedido = await gravado({ tipo: 'delivery', endereco: ENDERECO });
      const caminho: StatusPedido[] = [
        'confirmado',
        'em_preparo',
        'saiu_para_entrega',
        'concluido',
      ];

      const respostas: PedidoPainel[] = [];
      for (const destino of caminho) {
        respostas.push(respondido(await status(pedido.id, destino)));
      }

      expect(respostas.map((r) => r.status)).toEqual(caminho);
      expect(respostas.map((r) => r.acoes.proximoStatus)).toEqual([
        'em_preparo',
        'saiu_para_entrega',
        'concluido',
        null,
      ]);
      expect(respostas[0]).toMatchObject({
        id: pedido.id,
        endereco: ENDERECO,
        cliente: { nome: 'Carla', whatsapp: '13999990000' },
        itens: [expect.objectContaining({ observacao: 'sem cebola' })],
        acoes: { podeRecusar: false, podeCancelar: true },
      });
      expect(await documento(pedido.id)).toMatchObject({
        status: 'concluido',
        concluidoEm: AGORA,
        historicoStatus: [
          { status: 'novo', em: CRIADO_EM },
          ...caminho.map((s) => ({ status: s, em: AGORA })),
        ],
      });
      expect(aviso).toHaveBeenCalledTimes(4);
    });

    it('RF09: o caminho completo de uma Retirada', async () => {
      const pedido = await gravado({ tipo: 'retirada' });

      for (const destino of [
        'confirmado',
        'em_preparo',
        'pronto_para_retirada',
        'concluido',
      ]) {
        respondido(await status(pedido.id, destino));
      }

      expect((await documento(pedido.id)).historicoStatus).toHaveLength(5);
    });

    it.each<[StatusPedido, 'delivery' | 'retirada', string, string]>([
      ['em_preparo', 'retirada', 'saiu_para_entrega', 'Em Preparo'],
      ['em_preparo', 'delivery', 'pronto_para_retirada', 'Em Preparo'],
      ['confirmado', 'delivery', 'confirmado', 'Confirmado'],
      ['novo', 'retirada', 'em_preparo', 'Novo'],
    ])(
      'RF09: de %s (%s) para %s responde 422 TRANSICAO_STATUS_INVALIDA com o status atual, sem gravar',
      async (atual, tipo, destino, rotulo) => {
        const pedido = await gravado({
          status: atual,
          tipo,
          endereco: tipo === 'delivery' ? ENDERECO : null,
        });

        const erro = erroDa(
          await status(pedido.id, destino),
          422,
          'TRANSICAO_STATUS_INVALIDA',
        );

        expect(erro).toEqual({
          codigo: 'TRANSICAO_STATUS_INVALIDA',
          mensagem: `Esta mudança não é permitida: o pedido está em ${rotulo}.`,
          detalhes: [],
        });
        expect((await documento(pedido.id)).historicoStatus).toHaveLength(1);
        expect(aviso).not.toHaveBeenCalled();
      },
    );

    it('RF09 e seção 5.1: dois avanços simultâneos para o mesmo destino geram um único registro', async () => {
      const pedido = await gravado();

      const respostas = await Promise.all([
        status(pedido.id, 'confirmado'),
        status(pedido.id, 'confirmado'),
      ]);

      expect(respostas.map((r) => r.status).sort()).toEqual([200, 422]);
      const gravadoDepois = await documento(pedido.id);
      expect(gravadoDepois.historicoStatus).toEqual([
        { status: 'novo', em: CRIADO_EM },
        { status: 'confirmado', em: AGORA },
      ]);
      expect(aviso).toHaveBeenCalledTimes(1);
    });

    it('RF17 e E2-2: confirmar grava a previsão com o tempo do tipo; mudar o tempo depois não muda o pedido', async () => {
      const delivery = await gravado({ tipo: 'delivery', endereco: ENDERECO });
      const retirada = await gravado({ tipo: 'retirada' });

      respondido(await status(delivery.id, 'confirmado'));
      respondido(await status(retirada.id, 'confirmado'));
      await definirTempos(90, 90);

      expect((await documento(delivery.id)).previsaoEm).toEqual(
        new Date('2026-11-20T22:45:00.000Z'),
      );
      expect((await documento(retirada.id)).previsaoEm).toEqual(
        new Date('2026-11-20T22:20:00.000Z'),
      );
    });

    it('E2-2: loja sem tempo informado grava previsão null', async () => {
      await definirTempos(null, null);
      const pedido = await gravado({ tipo: 'delivery', endereco: ENDERECO });

      respondido(await status(pedido.id, 'confirmado'));

      expect(await documento(pedido.id)).toMatchObject({
        status: 'confirmado',
        previsaoEm: null,
      });
    });

    describe('despacho com entregador (RF28, seção 11.25)', () => {
      let entregadores: ReturnType<typeof clientePainel>;

      async function cadastrar(token = tokenAna, nome = 'Zé Moto') {
        const resposta = await entregadores.chamar('post', '', token, {
          nome,
          whatsapp: '11955554444',
        });
        expect(resposta.status).toBe(201);
        return entregadorSchema.parse(resposta.body);
      }

      const despachar = (id: string, entregadorId: unknown, token = tokenAna) =>
        painel.chamar('post', `/${id}/status`, token, {
          status: 'saiu_para_entrega',
          entregadorId,
        });

      const emPreparo = () =>
        gravado({ tipo: 'delivery', endereco: ENDERECO, status: 'em_preparo' });

      beforeAll(() => {
        entregadores = clientePainel(app, '/api/painel/entregadores');
      });

      it('grava a cópia, responde entregador { id, nome } e o Kanban e o pedido gravado mostram o mesmo', async () => {
        const pedido = await emPreparo();
        const zeh = await cadastrar();

        const resposta = respondido(await despachar(pedido.id, zeh.id));

        expect(resposta.entregador).toEqual({ id: zeh.id, nome: 'Zé Moto' });
        expect((await listar()).map((p) => p.entregador)).toEqual([
          { id: zeh.id, nome: 'Zé Moto' },
        ]);
        const doc = await documento(pedido.id);
        expect(doc.entregador?.entregadorId.toHexString()).toBe(zeh.id);
        expect(doc.entregador).toMatchObject({
          nome: 'Zé Moto',
          whatsapp: '11955554444',
        });
      });

      it('desativar o entregador depois do despacho não muda o pedido nem a cópia', async () => {
        const pedido = await emPreparo();
        const zeh = await cadastrar();
        await despachar(pedido.id, zeh.id);

        const desativado = await entregadores.chamar(
          'patch',
          `/${zeh.id}/ativo`,
          tokenAna,
          { ativo: false },
        );

        expect(desativado.status).toBe(200);
        expect((await listar()).map((p) => p.entregador)).toEqual([
          { id: zeh.id, nome: 'Zé Moto' },
        ]);
      });

      it('entregador inexistente: 404 ENTREGADOR_NAO_ENCONTRADO e o pedido não muda', async () => {
        const pedido = await emPreparo();

        erroDa(
          await despachar(pedido.id, 'eeeeeeeeeeeeeeeeeeeeeeee'),
          404,
          'ENTREGADOR_NAO_ENCONTRADO',
        );

        expect(await documento(pedido.id)).toMatchObject({
          status: 'em_preparo',
          entregador: null,
        });
        expect(aviso).not.toHaveBeenCalled();
      });

      it('RNF14: entregador da loja Beto no pedido da loja Ana é ENTREGADOR_NAO_ENCONTRADO', async () => {
        const pedido = await emPreparo();
        const deBeto = await cadastrar(tokenBeto, 'Beto Moto');

        erroDa(
          await despachar(pedido.id, deBeto.id),
          404,
          'ENTREGADOR_NAO_ENCONTRADO',
        );

        expect(await documento(pedido.id)).toMatchObject({
          status: 'em_preparo',
        });
      });

      it('entregador desativado: 422 ENTREGADOR_INATIVO e o pedido não muda', async () => {
        const pedido = await emPreparo();
        const zeh = await cadastrar();
        await entregadores.chamar('patch', `/${zeh.id}/ativo`, tokenAna, {
          ativo: false,
        });

        const erro = erroDa(
          await despachar(pedido.id, zeh.id),
          422,
          'ENTREGADOR_INATIVO',
        );

        expect(erro.mensagem).toBe(
          'Este entregador está desativado. Escolha outro.',
        );
        expect(await documento(pedido.id)).toMatchObject({
          status: 'em_preparo',
          entregador: null,
        });
      });

      it('transição inválida responde TRANSICAO_STATUS_INVALIDA antes de olhar o entregador', async () => {
        const pedido = await gravado({
          tipo: 'retirada',
          status: 'em_preparo',
        });

        erroDa(
          await despachar(pedido.id, 'eeeeeeeeeeeeeeeeeeeeeeee'),
          422,
          'TRANSICAO_STATUS_INVALIDA',
        );
      });
    });

    it('RF28: entregadorId com outro status responde 400 VALIDACAO no campo entregadorId', async () => {
      const pedido = await gravado({ tipo: 'delivery', endereco: ENDERECO });

      const resposta = await painel.chamar(
        'post',
        `/${pedido.id}/status`,
        tokenAna,
        { status: 'confirmado', entregadorId: 'eeeeeeeeeeeeeeeeeeeeeeee' },
      );

      const erro = erroDa(resposta, 400, 'VALIDACAO');
      expect(erro.detalhes.map((d) => d.campo)).toEqual(['entregadorId']);
    });

    it('RF28: entregadorId null despacha sem entregador, e o pedido do painel traz entregador null', async () => {
      const pedido = await gravado({
        tipo: 'delivery',
        endereco: ENDERECO,
        status: 'em_preparo',
      });

      const resposta = await painel.chamar(
        'post',
        `/${pedido.id}/status`,
        tokenAna,
        { status: 'saiu_para_entrega', entregadorId: null },
      );

      expect(respondido(resposta)).toMatchObject({ entregador: null });
      expect((await listar()).map((p) => p.entregador)).toEqual([null]);
      expect((await documento(pedido.id)).entregador).toBeNull();
    });

    it('status fora da lista do avanço (ex: cancelado) responde 400 VALIDACAO', async () => {
      const pedido = await gravado();

      const erro = erroDa(
        await status(pedido.id, 'cancelado'),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map((d) => d.campo)).toEqual(['status']);
    });
  });

  describe('POST /api/painel/pedidos/:pedidoId/recusa e /cancelamento (RF26)', () => {
    it('recusar um novo grava recusado e o motivo digitado; o pedido sai do Kanban', async () => {
      const pedido = await gravado();

      expect(
        respondido(await recusar(pedido.id, '  Acabou o pão.  ')),
      ).toMatchObject({
        status: 'recusado',
        acoes: { proximoStatus: null, podeRecusar: false, podeCancelar: false },
      });
      expect(await documento(pedido.id)).toMatchObject({
        status: 'recusado',
        motivoCancelamento: 'Acabou o pão.',
        historicoStatus: [
          { status: 'novo' },
          { status: 'recusado', em: AGORA },
        ],
      });
      expect(aviso).toHaveBeenCalledTimes(1);
      expect(await listar()).toEqual([]);
    });

    it('cancelar um em preparo grava cancelado e o motivo digitado', async () => {
      const pedido = await gravado({ status: 'em_preparo' });

      expect(
        respondido(await cancelar(pedido.id, 'Sem entregador.')).status,
      ).toBe('cancelado');
      expect(await documento(pedido.id)).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'Sem entregador.',
      });
    });

    it('recusar fora do novo e cancelar no novo (E2-4) respondem 422 TRANSICAO_STATUS_INVALIDA', async () => {
      const confirmado = await gravado({ status: 'confirmado' });
      const novo = await gravado();

      expect(
        erroDa(
          await recusar(confirmado.id, 'Motivo.'),
          422,
          'TRANSICAO_STATUS_INVALIDA',
        ).mensagem,
      ).toBe('Esta mudança não é permitida: o pedido está em Confirmado.');
      expect(
        erroDa(
          await cancelar(novo.id, 'Motivo.'),
          422,
          'TRANSICAO_STATUS_INVALIDA',
        ).mensagem,
      ).toBe('Esta mudança não é permitida: o pedido está em Novo.');
      expect((await documento(novo.id)).status).toBe('novo');
    });

    it('RF26: motivo vazio ou acima de 200 caracteres responde 400 VALIDACAO no campo motivo', async () => {
      const pedido = await gravado();

      for (const motivo of ['   ', 'x'.repeat(201), undefined]) {
        const erro = erroDa(await recusar(pedido.id, motivo), 400, 'VALIDACAO');
        expect(erro.detalhes.map((d) => d.campo)).toEqual(['motivo']);
      }
      expect(
        erroDa(await recusar(pedido.id, '   '), 400, 'VALIDACAO').detalhes,
      ).toEqual([
        { campo: 'motivo', mensagem: 'Informe o motivo para o cliente.' },
      ]);
      respondido(await recusar(pedido.id, 'x'.repeat(200)));
    });
  });

  describe('GET /api/painel/pedidos (seção 5.1, E2-3)', () => {
    it('em andamento e concluídos desde 00:00 de hoje em São Paulo, por criadoEm, com as ações de cada status', async () => {
      const ids: Record<string, string> = {};
      for (const [nome, campos] of Object.entries<Partial<Pedido>>({
        novo: {},
        confirmado: { status: 'confirmado' },
        emPreparo: { status: 'em_preparo' },
        saiu: {
          status: 'saiu_para_entrega',
          tipo: 'delivery',
          endereco: ENDERECO,
        },
        pronto: { status: 'pronto_para_retirada' },
        hojeMeiaNoite: {
          status: 'concluido',
          concluidoEm: new Date('2026-11-20T03:00:00.000Z'),
        },
        ontem2359: {
          status: 'concluido',
          concluidoEm: new Date('2026-11-20T02:59:00.000Z'),
        },
        aguardando: { status: 'aguardando_pagamento' },
        recusado: { status: 'recusado', motivoCancelamento: 'Fechando.' },
        cancelado: { status: 'cancelado', motivoCancelamento: 'Sem gás.' },
      })) {
        ids[nome] = (await gravado(campos)).id;
      }
      await gravado({}, tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb'));
      // criadoEm é imutável no Mongoose: muda direto na coleção.
      await pedidos.collection.updateOne(
        { _id: new Types.ObjectId(ids.pronto) },
        { $set: { criadoEm: new Date('2026-11-01T12:00:00.000Z') } },
      );

      const lista = await listar();

      expect(lista.map((p) => p.id)).toEqual([
        ids.pronto,
        ids.novo,
        ids.confirmado,
        ids.emPreparo,
        ids.saiu,
        ids.hojeMeiaNoite,
      ]);
      expect(lista.map((p) => [p.status, p.acoes])).toEqual([
        [
          'pronto_para_retirada',
          {
            proximoStatus: 'concluido',
            podeRecusar: false,
            podeCancelar: true,
          },
        ],
        [
          'novo',
          {
            proximoStatus: 'confirmado',
            podeRecusar: true,
            podeCancelar: false,
          },
        ],
        [
          'confirmado',
          {
            proximoStatus: 'em_preparo',
            podeRecusar: false,
            podeCancelar: true,
          },
        ],
        [
          'em_preparo',
          {
            proximoStatus: 'pronto_para_retirada',
            podeRecusar: false,
            podeCancelar: true,
          },
        ],
        [
          'saiu_para_entrega',
          {
            proximoStatus: 'concluido',
            podeRecusar: false,
            podeCancelar: true,
          },
        ],
        [
          'concluido',
          { proximoStatus: null, podeRecusar: false, podeCancelar: false },
        ],
      ]);
    });

    it('seção 5.3: o pagamento em Dinheiro traz o troco para e o troco a levar', async () => {
      await gravado({ formaPagamento: 'dinheiro', trocoPara: 2000 });

      expect((await listar())[0].pagamento).toEqual({
        forma: 'dinheiro',
        trocoPara: 2000,
        troco: 500,
        pix: null,
      });
    });
  });

  describe('GET /api/painel/pedidos/estornos-pix (RF26, E3-5 b)', () => {
    async function estorno(
      tenantId: TenantId,
      situacao: string,
      estornoEm: Date,
      campos: Partial<Pedido> = {},
    ): Promise<string> {
      const pedido = await gravado(
        { status: 'recusado', formaPagamento: 'pix', ...campos },
        tenantId,
      );
      const repositorioPagamentos = app.get<RepositorioPagamentos>(
        REPOSITORIO_PAGAMENTOS,
        { strict: false },
      );
      await repositorioPagamentos.inserir(tenantId, {
        pedidoId: pedido.id,
        provedor: 'mercado_pago',
        idConta: 'conta-1',
        idExterno: `ext-${pedido.id}`,
        copiaECola: 'copia-secreta',
        expiraEm: AGORA,
        valor: 1500,
      });
      await app
        .get<Model<DocumentoPagamento>>(getModelToken(MODELO_PAGAMENTOS), {
          strict: false,
        })
        .updateOne(
          { pedidoId: pedido.id },
          { situacao, estornoSolicitadoEm: estornoEm },
        );
      return pedido.id;
    }

    async function estornos(token = tokenAna) {
      const resposta = await painel.chamar('get', '/estornos-pix', token);
      expect(resposta.status).toBe(200);
      return listaEstornosPixSchema.parse(resposta.body).pedidos;
    }

    it('os de hoje no fuso de São Paulo, do mais recente ao mais antigo, só da loja, sem o Copia e Cola', async () => {
      await app
        .get<Model<DocumentoPagamento>>(getModelToken(MODELO_PAGAMENTOS), {
          strict: false,
        })
        .deleteMany({});
      const antigo = await estorno(
        ana,
        'estornado',
        new Date('2026-11-20T03:00:00.000Z'),
      );
      const recente = await estorno(
        ana,
        'estorno_falhou',
        new Date('2026-11-20T22:00:00.000Z'),
        { status: 'cancelado' },
      );
      await estorno(ana, 'estornado', new Date('2026-11-20T02:59:59.999Z'));
      await gravado({ status: 'cancelado', formaPagamento: 'dinheiro' });
      await gravado({ status: 'novo', formaPagamento: 'pix' });
      await estorno(
        tenantIdDe(String(new Types.ObjectId())),
        'estornado',
        new Date('2026-11-20T22:00:00.000Z'),
      );

      const lista = await estornos();

      expect(lista.map((p) => [p.id, p.pagamento.pix?.situacao])).toEqual([
        [recente, 'estorno_falhou'],
        [antigo, 'estornado'],
      ]);
      expect(await estornos(tokenBeto)).toEqual([]);
      expect(JSON.stringify(lista)).not.toContain('copia-secreta');
    });

    it('sem token: 401; Super Admin: 403', async () => {
      erroDa(
        await painel.chamar('get', '/estornos-pix'),
        401,
        'NAO_AUTENTICADO',
      );
      erroDa(
        await painel.chamar('get', '/estornos-pix', tokenSuperAdmin()),
        403,
        'ACESSO_NEGADO',
      );
    });
  });

  describe('GET /api/painel/pedidos/cancelados-automaticamente (RF38, R3-6 a)', () => {
    async function cancelados(token = tokenAna) {
      const resposta = await painel.chamar(
        'get',
        '/cancelados-automaticamente',
        token,
      );
      expect(resposta.status).toBe(200);
      return listaCanceladosAutomaticamenteSchema.parse(resposta.body).pedidos;
    }

    const cancelado = (campos: Partial<Pedido>, tenantId = ana) =>
      gravado(
        {
          status: 'cancelado',
          origemCancelamento: 'falta_resposta',
          canceladoEm: new Date('2026-11-20T21:00:00.000Z'),
          ...campos,
        },
        tenantId,
      );

    it('só os de falta de resposta de hoje, de qualquer forma de pagamento, do mais recente ao mais antigo, só da loja', async () => {
      const antigo = await cancelado({
        formaPagamento: 'dinheiro',
        canceladoEm: new Date('2026-11-20T03:00:00.000Z'),
      });
      const recente = await cancelado({ formaPagamento: 'pix' });
      await cancelado({ canceladoEm: new Date('2026-11-20T02:59:59.999Z') });
      await cancelado({ origemCancelamento: 'lojista' });
      await cancelado({ origemCancelamento: 'pix_expirado' });
      await cancelado({}, tenantIdDe(String(new Types.ObjectId())));

      const lista = await cancelados();

      expect(lista.map((p) => p.id)).toEqual([recente.id, antigo.id]);
      expect(await cancelados(tokenBeto)).toEqual([]);
    });

    it('sem token: 401; Super Admin: 403', async () => {
      erroDa(
        await painel.chamar('get', '/cancelados-automaticamente'),
        401,
        'NAO_AUTENTICADO',
      );
      erroDa(
        await painel.chamar(
          'get',
          '/cancelados-automaticamente',
          tokenSuperAdmin(),
        ),
        403,
        'ACESSO_NEGADO',
      );
    });
  });

  describe('isolamento e acesso (RNF08, RNF14)', () => {
    it('pedido de outra loja responde 404 PEDIDO_NAO_ENCONTRADO nas três rotas e não muda', async () => {
      const pedido = await gravado();

      for (const resposta of [
        await status(pedido.id, 'confirmado', tokenBeto),
        await recusar(pedido.id, 'Motivo.', tokenBeto),
        await cancelar(pedido.id, 'Motivo.', tokenBeto),
      ]) {
        expect(erroDa(resposta, 404, 'PEDIDO_NAO_ENCONTRADO')).toEqual({
          codigo: 'PEDIDO_NAO_ENCONTRADO',
          mensagem: 'Pedido não encontrado.',
          detalhes: [],
        });
      }
      expect(await listar(tokenBeto)).toEqual([]);
      expect(await documento(pedido.id)).toMatchObject({
        status: 'novo',
        historicoStatus: [{ status: 'novo' }],
      });
    });

    it('pedidoId fora do formato: 400 VALIDACAO; inexistente: 404', async () => {
      erroDa(await status('123', 'confirmado'), 400, 'VALIDACAO');
      erroDa(
        await status('ffffffffffffffffffffffff', 'confirmado'),
        404,
        'PEDIDO_NAO_ENCONTRADO',
      );
    });

    it('sem token: 401 NAO_AUTENTICADO; Super Admin: 403 ACESSO_NEGADO', async () => {
      erroDa(await painel.chamar('get', ''), 401, 'NAO_AUTENTICADO');
      erroDa(
        await painel.chamar('get', '', tokenSuperAdmin()),
        403,
        'ACESSO_NEGADO',
      );
    });
  });
});
