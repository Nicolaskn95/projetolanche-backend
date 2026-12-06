import { randomUUID } from 'node:crypto';

import { getQueueToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cargaPedidoPainelSchema,
  cargaPedidoPublicoSchema,
  categoriaSchema,
  pedidoPublicoSchema,
  produtoSchema,
  type CriarPedidoEntrada,
  type PedidoPublico,
} from '../../../../../../src/contratos';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import { MODELO_CLIENTES } from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { FILA_CANCELAMENTO_AUTOMATICO } from '../../../../../../src/compartilhado/filas/filas';
import { VarrerPedidosNovos } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pedidos-novos.caso-de-uso';
import { MODELO_CONTADORES } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/contadores.esquema';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { AGORA_SEGUNDOS } from '../../../../../apoio/controlador-acesso-teste';
import { clientePainel } from '../../../../../apoio/painel-http-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import {
  aguardar,
  conectado,
  conectar,
  escutar,
  eventos,
  semEvento,
  tokenLojista,
} from '../../../../../apoio/tempo-real-teste';

/** O relógio fixo de teste: sábado, 19:30 em São Paulo; as lojas abrem no sábado das 18:00 às 23:00. */
const DADOS_LOJA = {
  telefone: '13987654321',
  endereco: {
    cep: '11010000',
    logradouro: 'Rua do Comércio',
    numero: '1',
    complemento: null,
    bairro: 'Centro',
    cidade: 'Santos',
    uf: 'SP',
  },
};
const SEM_HORARIO = [] as const;
const HORARIOS = {
  domingo: SEM_HORARIO,
  segunda: SEM_HORARIO,
  terca: SEM_HORARIO,
  quarta: SEM_HORARIO,
  quinta: SEM_HORARIO,
  sexta: SEM_HORARIO,
  sabado: [{ abertura: '18:00', fechamento: '23:00' }],
};
const ANA = 'lanche-trp-ana';
const BETO = 'lanche-trp-beto';

describe('avisos dos pedidos em tempo real (aplicação inteira, MongoDB e Redis de teste)', () => {
  let app: INestApplication<App>;
  let base: string;
  let painel: ReturnType<typeof clientePainel>;
  let pedidos: Model<DocumentoPedido>;
  let tokenAna: string;
  let burger: string;
  const tenant: Record<string, string> = {};
  const abertos: Socket[] = [];

  async function abrir(namespace: string, auth: object): Promise<Socket> {
    const socket = conectar(base, namespace, auth);
    abertos.push(socket);
    return conectado(socket);
  }

  const doPainel = (slug: string) =>
    abrir('/painel', {
      tokenAcesso: tokenLojista(tenant[slug], { iat: AGORA_SEGUNDOS }),
    });

  const doAcompanhamento = (slug: string, tokenAcompanhamento: string) =>
    abrir('/acompanhamento', { slug, tokenAcompanhamento });

  async function lojaRecebendo(prefixo: string): Promise<string> {
    const token = await painel.cadastrar(prefixo);
    for (const [caminho, corpo] of [
      ['/api/painel/loja/dados', { nome: `Lanche ${prefixo}`, ...DADOS_LOJA }],
      ['/api/painel/loja/horarios', { horarios: HORARIOS }],
    ] as const) {
      await request(app.getHttpServer())
        .put(caminho)
        .set('Authorization', `Bearer ${token}`)
        .send(corpo)
        .expect(200);
    }
    const loja = await app
      .get<Model<DocumentoLoja>>(getModelToken(MODELO_LOJAS), { strict: false })
      .findOne({ slug: `lanche-${prefixo}` })
      .orFail();
    tenant[`lanche-${prefixo}`] = loja._id.toHexString();
    return token;
  }

  const entrada = (): CriarPedidoEntrada => ({
    chaveIdempotencia: randomUUID(),
    cliente: { nome: 'Carla', whatsapp: '13999990000' },
    itens: [
      {
        produtoId: burger,
        quantidade: 1,
        observacao: null,
        opcoes: [],
        precoUnitarioEsperado: 1500,
      },
    ],
    entrega: { tipo: 'retirada' },
    pagamento: { forma: 'cartao_entrega' },
  });

  async function criado(corpo: CriarPedidoEntrada): Promise<PedidoPublico> {
    const resposta = await request(app.getHttpServer())
      .post(`/api/publico/lojas/${ANA}/pedidos`)
      .send(corpo)
      .expect(201);
    return pedidoPublicoSchema.parse(resposta.body);
  }

  beforeAll(async () => {
    app = await subirAplicacao({}, new RelogioFixo());
    base = await escutar(app);
    painel = clientePainel(app, '/api/painel');
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_PRODUTOS,
      MODELO_PEDIDOS,
      MODELO_CLIENTES,
      MODELO_CONTADORES,
    );
    pedidos = app.get(getModelToken(MODELO_PEDIDOS), { strict: false });
    tokenAna = await lojaRecebendo('trp-ana');
    await lojaRecebendo('trp-beto');
    const categoria = categoriaSchema.parse(
      (
        await painel.chamar('post', '/cardapio/categorias', tokenAna, {
          nome: 'Lanches',
        })
      ).body,
    );
    burger = produtoSchema.parse(
      (
        await painel.chamar('post', '/cardapio/produtos', tokenAna, {
          categoriaId: categoria.id,
          nome: 'X-Burger',
          descricao: 'Pão, carne e queijo',
          preco: 1500,
          gruposOpcoesIds: [],
        })
      ).body,
    ).id;
  });

  afterEach(() => {
    abertos.splice(0).forEach((socket) => socket.close());
  });

  afterAll(async () => {
    await app.close();
  });

  it('RF09: o pedido criado chega como pedido:recebido à sala da loja, e a outra loja não recebe nada (RNF14)', async () => {
    const recebidosAna = eventos(await doPainel(ANA), 'pedido:recebido');
    const deBeto = await doPainel(BETO);
    const recebidosBeto = [
      ...eventos(deBeto, 'pedido:recebido'),
      ...eventos(deBeto, 'pedido:atualizado'),
    ];

    const pedido = await criado(entrada());
    await aguardar(() => recebidosAna.length > 0);
    await semEvento();

    expect(recebidosAna).toHaveLength(1);
    const carga = cargaPedidoPainelSchema.parse(recebidosAna[0]);
    expect(carga.pedido).toMatchObject({
      numero: pedido.numero,
      status: 'novo',
      cliente: { nome: 'Carla', whatsapp: '13999990000' },
    });
    const documento = await pedidos.findOne({ numero: pedido.numero }).orFail();
    expect(carga.pedido.id).toBe(documento._id.toHexString());
    expect(recebidosBeto).toEqual([]);
  });

  it('RNF10: a repetição idempotente da criação não emite de novo', async () => {
    const recebidos = eventos(await doPainel(ANA), 'pedido:recebido');
    const corpo = entrada();

    await criado(corpo);
    await aguardar(() => recebidos.length > 0);
    await criado(corpo);
    await semEvento();

    expect(recebidos).toHaveLength(1);
  });

  it('RF17: avançar o status faz chegar pedido:atualizado ao painel da loja e ao acompanhamento do pedido', async () => {
    const pedido = await criado(entrada());
    const outro = await criado(entrada());
    const noPainel = eventos(await doPainel(ANA), 'pedido:atualizado');
    const noAcompanhamento = eventos(
      await doAcompanhamento(ANA, pedido.tokenAcompanhamento),
      'pedido:atualizado',
    );
    const noOutroPedido = eventos(
      await doAcompanhamento(ANA, outro.tokenAcompanhamento),
      'pedido:atualizado',
    );
    const documento = await pedidos.findOne({ numero: pedido.numero }).orFail();

    await painel
      .chamar(
        'post',
        `/pedidos/${documento._id.toHexString()}/status`,
        tokenAna,
        { status: 'confirmado' },
      )
      .expect(200);
    await aguardar(() => noPainel.length > 0 && noAcompanhamento.length > 0);
    await semEvento();

    expect(noPainel).toHaveLength(1);
    expect(cargaPedidoPainelSchema.parse(noPainel[0]).pedido).toMatchObject({
      id: documento._id.toHexString(),
      status: 'confirmado',
    });
    expect(noAcompanhamento).toHaveLength(1);
    expect(
      cargaPedidoPublicoSchema.parse(noAcompanhamento[0]).pedido,
    ).toMatchObject({
      numero: pedido.numero,
      status: 'confirmado',
      podeCancelar: false,
    });
    expect(noOutroPedido).toEqual([]);
  });

  describe('cancelamento automático por falta de resposta (RF37, RF38, seção 5.7)', () => {
    const lojas = () =>
      app.get<Model<DocumentoLoja>>(getModelToken(MODELO_LOJAS), {
        strict: false,
      });
    const travar = (travada: boolean) =>
      lojas().updateOne(
        { slug: ANA },
        { pausada: travada, bloqueadaPeloSuperAdmin: travada },
      );

    afterEach(async () => {
      await travar(false);
    });

    it('agendamento perdido, loja pausada e bloqueada: a varredura cancela; o painel da loja recebe atualizado e depois cancelado_automaticamente; a outra loja nada', async () => {
      const pedido = await criado(entrada());
      const documento = await pedidos
        .findOne({ numero: pedido.numero, tenantId: tenant[ANA] })
        .orFail();
      const id = documento._id.toHexString();
      await pedidos.updateOne(
        { _id: id },
        { limiteAceiteEm: new Date('2026-11-14T22:00:00.000Z') },
      );
      // O agendamento da criação se perdeu: só a varredura pode pedir o cancelamento.
      const fila = app.get<Queue>(getQueueToken(FILA_CANCELAMENTO_AUTOMATICO));
      expect(await fila.remove(`aceite-${id}`)).toBe(1);
      await travar(true);
      const ordem: string[] = [];
      const painelAna = await doPainel(ANA);
      painelAna.onAny((nome: string) => ordem.push(nome));
      const automaticos = eventos(
        painelAna,
        'pedido:cancelado_automaticamente',
      );
      const deBeto = eventos(
        await doPainel(BETO),
        'pedido:cancelado_automaticamente',
      );
      const noAcompanhamento = eventos(
        await doAcompanhamento(ANA, pedido.tokenAcompanhamento),
        'pedido:atualizado',
      );

      await app.get(VarrerPedidosNovos).executar();
      await aguardar(() => automaticos.length > 0, 5000);
      await semEvento();

      expect(ordem).toEqual([
        'pedido:atualizado',
        'pedido:cancelado_automaticamente',
      ]);
      expect(
        cargaPedidoPainelSchema.parse(automaticos[0]).pedido,
      ).toMatchObject({
        id,
        status: 'cancelado',
        origemCancelamento: 'falta_resposta',
      });
      expect(deBeto).toEqual([]);
      expect(noAcompanhamento).toHaveLength(1);
      expect(
        cargaPedidoPublicoSchema.parse(noAcompanhamento[0]).pedido,
      ).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: 'A loja não confirmou seu pedido a tempo.',
      });
      const gravado = await pedidos.findById(id).lean().orFail();
      expect(gravado).toMatchObject({
        status: 'cancelado',
        origemCancelamento: 'falta_resposta',
      });
      expect(gravado.historicoStatus).toHaveLength(2);

      await travar(false);
      const confirmar = await painel.chamar(
        'post',
        `/pedidos/${id}/status`,
        tokenAna,
        { status: 'confirmado' },
      );
      expect(confirmar.status).toBe(422);
      expect((confirmar.body as { codigo: string }).codigo).toBe(
        'TRANSICAO_STATUS_INVALIDA',
      );
    });
  });
});
