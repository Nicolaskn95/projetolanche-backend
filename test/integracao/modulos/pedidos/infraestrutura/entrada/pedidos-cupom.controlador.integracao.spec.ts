import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  categoriaSchema,
  listaPedidosPainelSchema,
  pedidoPublicoSchema,
  produtoSchema,
  type CriarPedidoEntrada,
  type EnderecoEntrega,
  type PedidoPublico,
} from '../../../../../../src/contratos';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import {
  MODELO_CLIENTES,
  type DocumentoCliente,
} from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import {
  MODELO_CUPONS,
  type DocumentoCupom,
} from '../../../../../../src/modulos/cupons/infraestrutura/saida/cupons.esquema';
import {
  MODELO_USOS_CUPOM,
  type DocumentoUsoCupom,
} from '../../../../../../src/modulos/cupons/infraestrutura/saida/usos-cupom.esquema';
import { MODELO_ZONAS_ENTREGA } from '../../../../../../src/modulos/entregas/infraestrutura/saida/zonas-entrega.esquema';
import {
  MODELO_CONTADORES,
  type DocumentoContador,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/contadores.esquema';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

/** Sábado, 14/11/2026, 19:30 em São Paulo; a loja abre no sábado das 18:00 às 23:00. */
const SABADO_19H30 = new Date('2026-11-14T22:30:00.000Z');
const CARLA = '13999990000';
const BEMVINDO = {
  codigo: 'BemVindo',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: null,
  subtotalMinimo: 3000,
  limiteUsos: null,
  umUsoPorCliente: true,
};
const ENDERECO: EnderecoEntrega = {
  cep: '11015000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};

describe('cupom no pedido: desconto, reserva e devolução do uso (seções 5.2, 5.5, 5.6 e 11.29; aplicação inteira)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let pedidos: Model<DocumentoPedido>;
  let cupons: Model<DocumentoCupom>;
  let usos: Model<DocumentoUsoCupom>;
  let clientes: Model<DocumentoCliente>;
  let contadores: Model<DocumentoContador>;
  let ana: string;
  let beto: string;
  let burger: string;

  const modelo = <D>(nome: string) =>
    app.get<Model<D>>(getModelToken(nome), { strict: false });

  const http = () => request(app.getHttpServer());
  const noPainel = (
    metodo: 'post' | 'put' | 'patch' | 'delete',
    caminho: string,
    token: string,
    corpo?: object,
  ) =>
    http()
      [metodo](`/api/painel${caminho}`)
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);

  async function lojaCompleta(prefixo: string): Promise<string> {
    const token = await painel.cadastrar(prefixo);
    await noPainel('put', '/loja/dados', token, {
      nome: `Lanche ${prefixo}`,
      telefone: '13987654321',
      endereco: { ...ENDERECO, logradouro: 'Rua do Comércio', numero: '1' },
    }).expect(200);
    const horarios = Object.fromEntries(
      ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta'].map((d) => [
        d,
        [],
      ]),
    );
    await noPainel('put', '/loja/horarios', token, {
      horarios: {
        ...horarios,
        sabado: [{ abertura: '18:00', fechamento: '23:00' }],
      },
    }).expect(200);
    await noPainel('post', '/zonas-entrega', token, {
      cidade: 'Santos',
      bairro: 'Centro',
      taxa: 500,
    }).expect(201);
    return token;
  }

  async function produto(token: string): Promise<string> {
    const categoria = categoriaSchema.parse(
      (
        await noPainel('post', '/cardapio/categorias', token, {
          nome: 'Lanches',
        }).expect(201)
      ).body,
    );
    return produtoSchema.parse(
      (
        await noPainel('post', '/cardapio/produtos', token, {
          categoriaId: categoria.id,
          nome: 'X-Burger',
          descricao: 'Pão e carne.',
          preco: 2000,
          gruposOpcoesIds: [],
        }).expect(201)
      ).body,
    ).id;
  }

  async function cupom(campos: object = {}, token = ana): Promise<string> {
    const resposta = await noPainel('post', '/cupons', token, {
      ...BEMVINDO,
      ...campos,
    }).expect(201);
    return (resposta.body as { id: string }).id;
  }

  /** Dois X-Burger: subtotal 4000, desconto 500, taxa 500, total 4000. */
  const entrada = (
    campos: Partial<CriarPedidoEntrada> = {},
  ): CriarPedidoEntrada => ({
    chaveIdempotencia: randomUUID(),
    cliente: { nome: 'Carla', whatsapp: CARLA },
    itens: [
      {
        produtoId: burger,
        quantidade: 2,
        observacao: null,
        opcoes: [],
        precoUnitarioEsperado: 2000,
      },
    ],
    entrega: { tipo: 'delivery', endereco: ENDERECO, taxaEsperada: 500 },
    pagamento: { forma: 'cartao_entrega' },
    cupom: { codigo: 'bemvindo', descontoEsperado: 500 },
    ...campos,
  });

  const enviar = (corpo: object, slug = 'lanche-cup-ana') =>
    http().post(`/api/publico/lojas/${slug}/pedidos`).send(corpo);

  async function criado(corpo: object): Promise<PedidoPublico> {
    const resposta = await enviar(corpo);
    expect(resposta.status).toBe(201);
    return pedidoPublicoSchema.parse(resposta.body);
  }

  const usosRealizados = async (cupomId: string) =>
    (await cupons.findById(cupomId).lean())?.usosRealizados;

  const idDoPedido = async (numero: number) =>
    (await pedidos.findOne({ numero }).lean())!._id.toHexString();

  const recusar = async (numero: number) =>
    noPainel('post', `/pedidos/${await idDoPedido(numero)}/recusa`, ana, {
      motivo: 'Acabou o pão.',
    });

  const validar = (whatsapp: string | null) =>
    http()
      .post('/api/publico/lojas/lanche-cup-ana/cupons/validacao')
      .send({ codigo: 'bemvindo', subtotal: 4000, whatsapp });

  async function nadaGravado(): Promise<void> {
    expect(await pedidos.countDocuments()).toBe(0);
    expect(await clientes.countDocuments()).toBe(0);
    expect(await contadores.countDocuments()).toBe(0);
    expect(await usos.countDocuments()).toBe(0);
  }

  beforeAll(async () => {
    app = await subirAplicacao({}, new RelogioFixo(SABADO_19H30));
    painel = clientePainel(app);
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_PRODUTOS,
      MODELO_ZONAS_ENTREGA,
      MODELO_PEDIDOS,
      MODELO_CLIENTES,
      MODELO_CONTADORES,
      MODELO_CUPONS,
      MODELO_USOS_CUPOM,
    );
    pedidos = modelo(MODELO_PEDIDOS);
    cupons = modelo(MODELO_CUPONS);
    usos = modelo(MODELO_USOS_CUPOM);
    clientes = modelo(MODELO_CLIENTES);
    contadores = modelo(MODELO_CONTADORES);
    ana = await lojaCompleta('cup-ana');
    beto = await lojaCompleta('cup-beto');
    burger = await produto(ana);
  });

  beforeEach(async () => {
    await Promise.all([
      pedidos.deleteMany({}),
      cupons.deleteMany({}),
      usos.deleteMany({}),
      clientes.deleteMany({}),
      contadores.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('criação com cupom (RF18)', () => {
    it('201: grava o desconto e a cópia do cupom, devolve o total reduzido, soma o uso e grava a linha de usos_cupom', async () => {
      const cupomId = await cupom();

      const pedido = await criado(entrada());

      expect(pedido.total).toBe(4000);
      const gravado = (await pedidos.findOne().lean())!;
      expect(gravado).toMatchObject({
        subtotal: 4000,
        desconto: 500,
        taxaEntrega: 500,
        total: 4000,
        cupom: { cupomId: new Types.ObjectId(cupomId), codigo: 'BEMVINDO' },
      });
      expect(await usosRealizados(cupomId)).toBe(1);
      expect(await usos.find({}, { _id: 0 }).lean()).toEqual([
        {
          tenantId: gravado.tenantId,
          cupomId: new Types.ObjectId(cupomId),
          pedidoId: gravado._id,
          clienteWhatsapp: CARLA,
          umUsoPorCliente: true,
        },
      ]);
      const noPainelDoLojista = await http()
        .get('/api/painel/pedidos')
        .set('Authorization', `Bearer ${ana}`)
        .expect(200);
      expect(
        listaPedidosPainelSchema.parse(noPainelDoLojista.body).pedidos[0],
      ).toMatchObject({ total: 4000 });
    });

    it('seção 5.2: no Delivery, subtotal igual ao pedido mínimo e cupom é aceito; o troco é comparado ao total com desconto', async () => {
      await cupom();
      const regras = (pedidoMinimo: number) =>
        noPainel('put', '/loja/regras-pedido', ana, {
          pedidoMinimo,
          tempoEstimadoEntregaMinutos: null,
          tempoEstimadoRetiradaMinutos: null,
        }).expect(200);
      await regras(4000);
      try {
        const pedido = await criado(
          entrada({ pagamento: { forma: 'dinheiro', trocoPara: 4000 } }),
        );

        expect(pedido.total).toBe(4000);
        expect(await pedidos.findOne().lean()).toMatchObject({
          trocoPara: 4000,
        });
        erroDa(
          await enviar(
            entrada({
              cliente: { nome: 'Davi', whatsapp: '13988887777' },
              pagamento: { forma: 'dinheiro', trocoPara: 3999 },
            }),
          ),
          422,
          'TROCO_INSUFICIENTE',
        );
      } finally {
        await regras(0);
      }
    });

    it.each([
      [
        'vencido',
        { validoAte: '2026-11-13' },
        'Este cupom venceu em 13/11/2026.',
      ],
      [
        'esgotado',
        { limiteUsos: 1, umUsoPorCliente: false },
        'Este cupom esgotou.',
      ],
      [
        'abaixo do mínimo',
        { subtotalMinimo: 4001 },
        'Este cupom vale para pedidos a partir de R$ 40,01. Faltam R$ 0,01.',
      ],
    ])(
      'cupom %s: 422 CUPOM_INVALIDO com o motivo, sem criar pedido nem consumir número',
      async (caso, campos, mensagem) => {
        const cupomId = await cupom(campos);
        if (caso === 'esgotado') {
          await cupons.updateOne({ _id: cupomId }, { usosRealizados: 1 });
        }

        const erro = erroDa(await enviar(entrada()), 422, 'CUPOM_INVALIDO');

        expect(erro.mensagem).toBe(mensagem);
        expect(erro.detalhes).toEqual([{ campo: 'cupom.codigo', mensagem }]);
        await nadaGravado();
      },
    );

    it('RNF14: código de outra loja é "Cupom não encontrado."', async () => {
      await cupom({}, beto);

      const erro = erroDa(await enviar(entrada()), 422, 'CUPOM_INVALIDO');

      expect(erro.mensagem).toBe('Cupom não encontrado.');
      await nadaGravado();
    });

    it('E5-1: cupom percentual grava o desconto sobre o subtotal e total = subtotal - desconto + taxa; descontoEsperado diferente responde CUPOM_INVALIDO', async () => {
      await cupom({ desconto: { tipo: 'percentual', valor: 33 } });

      const divergente = erroDa(
        await enviar(
          entrada({ cupom: { codigo: 'BEMVINDO', descontoEsperado: 500 } }),
        ),
        422,
        'CUPOM_INVALIDO',
      );
      expect(divergente.detalhes[0].mensagem).toBe(
        'O desconto do cupom BEMVINDO mudou de R$ 5,00 para R$ 13,20.',
      );
      await nadaGravado();

      const pedido = await criado(
        entrada({ cupom: { codigo: 'BEMVINDO', descontoEsperado: 1320 } }),
      );

      expect(pedido.total).toBe(3180);
      expect(await pedidos.findOne().lean()).toMatchObject({
        subtotal: 4000,
        desconto: 1320,
        taxaEntrega: 500,
        total: 3180,
      });
    });

    it('seção 5.6: descontoEsperado diferente responde o que mudou no campo cupom.descontoEsperado', async () => {
      await cupom();

      const erro = erroDa(
        await enviar(
          entrada({ cupom: { codigo: 'BEMVINDO', descontoEsperado: 600 } }),
        ),
        422,
        'CUPOM_INVALIDO',
      );

      const mensagem =
        'O desconto do cupom BEMVINDO mudou de R$ 6,00 para R$ 5,00.';
      expect(erro.detalhes).toEqual([
        { campo: 'cupom.descontoEsperado', mensagem },
      ]);
      await nadaGravado();
    });

    it('seção 5.6: cupom desativado ou editado entre a validação e a criação: 422 CUPOM_INVALIDO', async () => {
      const cupomId = await cupom();
      expect((await validar(CARLA)).status).toBe(200);

      await noPainel('put', `/cupons/${cupomId}`, ana, {
        ...BEMVINDO,
        desconto: { tipo: 'valor_fixo', valor: 400 },
      }).expect(200);
      expect(
        erroDa(await enviar(entrada()), 422, 'CUPOM_INVALIDO').detalhes[0]
          .campo,
      ).toBe('cupom.descontoEsperado');

      await noPainel('patch', `/cupons/${cupomId}/ativo`, ana, {
        ativo: false,
      }).expect(200);
      expect(
        erroDa(await enviar(entrada()), 422, 'CUPOM_INVALIDO').mensagem,
      ).toBe('Este cupom não está disponível.');
      await nadaGravado();
    });
  });

  describe('concorrência (seção 5.5, RNF10)', () => {
    it('6 pedidos ao mesmo tempo num cupom com limite 4: exatamente 4 criados, os outros "Este cupom esgotou.", e a falha desfaz cliente, contador e pedido', async () => {
      const cupomId = await cupom({ limiteUsos: 4, umUsoPorCliente: false });

      const respostas = await Promise.all(
        Array.from({ length: 6 }, () => enviar(entrada())),
      );

      const status = respostas.map((r) => r.status).sort();
      expect(status).toEqual([201, 201, 201, 201, 422, 422]);
      for (const r of respostas.filter((x) => x.status === 422)) {
        expect(erroDa(r, 422, 'CUPOM_INVALIDO').mensagem).toBe(
          'Este cupom esgotou.',
        );
      }
      expect(await usosRealizados(cupomId)).toBe(4);
      expect(await usos.countDocuments()).toBe(4);
      expect(await pedidos.countDocuments()).toBe(4);
      expect((await contadores.findOne().lean())?.valor).toBe(4);
      expect((await clientes.findOne().lean())?.totalPedidos).toBe(4);
    });

    it('dois pedidos ao mesmo tempo do mesmo WhatsApp num cupom de um uso por cliente criam um só', async () => {
      const cupomId = await cupom();

      const respostas = await Promise.all([
        enviar(entrada()),
        enviar(entrada()),
      ]);

      expect(respostas.map((r) => r.status).sort()).toEqual([201, 422]);
      const recusada = respostas.find((r) => r.status === 422)!;
      expect(erroDa(recusada, 422, 'CUPOM_INVALIDO').mensagem).toBe(
        'Você já usou este cupom.',
      );
      expect(await usosRealizados(cupomId)).toBe(1);
      expect(await pedidos.countDocuments()).toBe(1);
    });

    it('RNF10: duas requisições ao mesmo tempo com a mesma chave e cupom de um uso por cliente respondem as duas 201 com o mesmo pedido', async () => {
      const cupomId = await cupom();
      const corpo = entrada();

      const [a, b] = await Promise.all([criado(corpo), criado(corpo)]);

      expect(b).toEqual(a);
      expect(await usosRealizados(cupomId)).toBe(1);
      expect(await pedidos.countDocuments()).toBe(1);
    });
  });

  describe('um uso por cliente e devolução do uso (seção 5.5)', () => {
    it('com uso reservado, o mesmo WhatsApp recebe "Você já usou este cupom." na validação e na criação; cancelado pelo cliente, pode usar de novo', async () => {
      const cupomId = await cupom();
      const { tokenAcompanhamento } = await criado(entrada());

      expect(erroDa(await validar(CARLA), 422, 'CUPOM_INVALIDO').mensagem).toBe(
        'Você já usou este cupom.',
      );
      expect((await validar(null)).status).toBe(200);
      expect((await validar('13988887777')).status).toBe(200);
      expect(
        erroDa(await enviar(entrada()), 422, 'CUPOM_INVALIDO').mensagem,
      ).toBe('Você já usou este cupom.');

      await http()
        .post(
          `/api/publico/lojas/lanche-cup-ana/pedidos/${tokenAcompanhamento}/cancelamento`,
        )
        .expect(200);

      expect(await usosRealizados(cupomId)).toBe(0);
      expect(await usos.countDocuments()).toBe(0);
      expect((await validar(CARLA)).status).toBe(200);
      expect((await criado(entrada())).numero).toBe(2);
      expect(await usosRealizados(cupomId)).toBe(1);
    });

    it('ligar a opção num cupom que já tinha usos conta os usos anteriores', async () => {
      const cupomId = await cupom({ umUsoPorCliente: false });
      await criado(entrada());

      await noPainel('put', `/cupons/${cupomId}`, ana, BEMVINDO).expect(200);

      expect(erroDa(await validar(CARLA), 422, 'CUPOM_INVALIDO').mensagem).toBe(
        'Você já usou este cupom.',
      );
    });

    it('recusar devolve o uso; recusar de novo responde 422 e não devolve duas vezes', async () => {
      const cupomId = await cupom({ umUsoPorCliente: false });
      await criado(entrada());
      await criado(entrada());

      expect((await recusar(1)).status).toBe(200);
      erroDa(await recusar(1), 422, 'TRANSICAO_STATUS_INVALIDA');

      expect(await usosRealizados(cupomId)).toBe(1);
      expect(await usos.countDocuments()).toBe(1);
    });

    it('cancelar pelo lojista devolve; concluir não devolve', async () => {
      const cupomId = await cupom({ umUsoPorCliente: false });
      await criado(entrada({ entrega: { tipo: 'retirada' } }));
      await criado(entrada({ entrega: { tipo: 'retirada' } }));
      const [primeiro, segundo] = [await idDoPedido(1), await idDoPedido(2)];
      const avancar = (id: string, status: string) =>
        noPainel('post', `/pedidos/${id}/status`, ana, { status }).expect(200);

      await avancar(primeiro, 'confirmado');
      await noPainel('post', `/pedidos/${primeiro}/cancelamento`, ana, {
        motivo: 'Sem gás.',
      }).expect(200);
      for (const status of [
        'confirmado',
        'em_preparo',
        'pronto_para_retirada',
        'concluido',
      ]) {
        await avancar(segundo, status);
      }

      expect(await usosRealizados(cupomId)).toBe(1);
      expect(await usos.find({}, { pedidoId: 1 }).lean()).toEqual([
        expect.objectContaining({ pedidoId: new Types.ObjectId(segundo) }),
      ]);
    });

    it('excluir o cupom remove as linhas de usos_cupom dele; cancelar depois o pedido muda o status sem tocar em cupom algum', async () => {
      const cupomId = await cupom();
      const outro = await cupom({ codigo: 'OUTRO', umUsoPorCliente: false });
      await criado(entrada());
      await criado(
        entrada({ cupom: { codigo: 'OUTRO', descontoEsperado: 500 } }),
      );

      await noPainel('delete', `/cupons/${cupomId}`, ana).expect(204);

      expect(await usos.countDocuments({ cupomId })).toBe(0);
      expect(await usos.countDocuments({ cupomId: outro })).toBe(1);
      expect((await recusar(1)).status).toBe(200);
      expect(await usosRealizados(outro)).toBe(1);
      expect(await usos.countDocuments()).toBe(1);
    });
  });
});
