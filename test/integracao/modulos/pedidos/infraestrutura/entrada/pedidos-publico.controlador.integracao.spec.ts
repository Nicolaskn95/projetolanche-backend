import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  categoriaSchema,
  grupoOpcoesSchema,
  pedidoPublicoSchema,
  produtoSchema,
  type CriarPedidoEntrada,
  type EnderecoEntrega,
  type PedidoPublico,
} from '../../../../../../src/contratos';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_GRUPOS_OPCOES } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/grupos-opcoes.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import {
  MODELO_CLIENTES,
  type DocumentoCliente,
} from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { MODELO_ZONAS_ENTREGA } from '../../../../../../src/modulos/entregas/infraestrutura/saida/zonas-entrega.esquema';
import {
  NOTIFICADOR_PEDIDOS,
  type NotificadorPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/notificador-pedidos.porta';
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

/** Sábado, 14/11/2026, 19:30 em São Paulo; as lojas abrem no sábado das 18:00 às 23:00. */
const SABADO_19H30 = new Date('2026-11-14T22:30:00.000Z');
const QUATRO_HORAS = 4 * 60 * 60 * 1000;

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
const HORARIOS = {
  domingo: [],
  segunda: [],
  terca: [],
  quarta: [],
  quinta: [],
  sexta: [],
  sabado: [{ abertura: '18:00', fechamento: '23:00' }],
};
const ENDERECO: EnderecoEntrega = {
  cep: '11015000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'centro',
  cidade: 'SANTOS',
  uf: 'SP',
};

describe('POST /api/publico/lojas/:slug/pedidos (aplicação inteira, MongoDB e Redis de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let relogio: RelogioFixo;
  let pedidos: Model<DocumentoPedido>;
  let clientes: Model<DocumentoCliente>;
  let contadores: Model<DocumentoContador>;
  let aviso: jest.SpyInstance<
    void,
    Parameters<NotificadorPedidos['pedidoRecebido']>
  >;
  let tokenAna: string;
  let burger: string;
  let bacon: { grupoId: string; opcaoId: string };
  let refri: string;
  let pizzaDeBeto: string;

  const modelo = <D>(nome: string) =>
    app.get<Model<D>>(getModelToken(nome), { strict: false });

  function noPainel(
    metodo: 'put' | 'patch' | 'post',
    caminho: string,
    token: string,
    corpo: object,
  ) {
    return request(app.getHttpServer())
      [metodo](caminho)
      .set('Authorization', `Bearer ${token}`)
      .send(corpo);
  }

  async function lojaCompleta(prefixo: string, taxa: number): Promise<string> {
    const token = await painel.cadastrar(prefixo);
    await noPainel('put', '/api/painel/loja/dados', token, {
      nome: `Lanche ${prefixo}`,
      ...DADOS_LOJA,
    }).expect(200);
    await noPainel('put', '/api/painel/loja/horarios', token, {
      horarios: HORARIOS,
    }).expect(200);
    await noPainel('post', '/api/painel/zonas-entrega', token, {
      cidade: 'Santos',
      bairro: 'Centro',
      taxa,
    }).expect(201);
    return token;
  }

  async function criadoNoCardapio<T>(
    esquema: { parse(valor: unknown): T },
    token: string,
    caminho: string,
    corpo: object,
  ): Promise<T> {
    const resposta = await painel.chamar('post', caminho, token, corpo);
    expect(resposta.status).toBe(201);
    return esquema.parse(resposta.body);
  }

  async function produto(
    token: string,
    nome: string,
    preco: number,
    gruposOpcoesIds: string[] = [],
  ): Promise<string> {
    const categoria = await criadoNoCardapio(
      categoriaSchema,
      token,
      '/categorias',
      {
        nome: `Categoria ${nome}`,
      },
    );
    return (
      await criadoNoCardapio(produtoSchema, token, '/produtos', {
        categoriaId: categoria.id,
        nome,
        descricao: `Descrição de ${nome}`,
        preco,
        gruposOpcoesIds,
      })
    ).id;
  }

  const entrada = (
    campos: Partial<CriarPedidoEntrada> = {},
  ): CriarPedidoEntrada => ({
    chaveIdempotencia: randomUUID(),
    cliente: { nome: 'Carla', whatsapp: '13999990000' },
    itens: [
      {
        produtoId: burger,
        quantidade: 2,
        observacao: 'sem cebola',
        opcoes: [bacon],
        precoUnitarioEsperado: 2400,
      },
    ],
    entrega: { tipo: 'delivery', endereco: ENDERECO, taxaEsperada: 500 },
    pagamento: { forma: 'cartao_entrega' },
    ...campos,
  });

  const RETIRADA = { tipo: 'retirada' } as const;

  const enviar = (slug: string, corpo: object) =>
    request(app.getHttpServer())
      .post(`/api/publico/lojas/${slug}/pedidos`)
      .send(corpo);

  async function criado(slug: string, corpo: object): Promise<PedidoPublico> {
    const resposta = await enviar(slug, corpo);
    expect(resposta.status).toBe(201);
    return pedidoPublicoSchema.parse(resposta.body);
  }

  async function nadaGravado(): Promise<void> {
    expect(await pedidos.countDocuments()).toBe(0);
    expect(await clientes.countDocuments()).toBe(0);
    expect(await contadores.countDocuments()).toBe(0);
    expect(aviso).not.toHaveBeenCalled();
  }

  beforeAll(async () => {
    relogio = new RelogioFixo(SABADO_19H30);
    app = await subirAplicacao({}, relogio);
    painel = clientePainel(app);
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_PRODUTOS,
      MODELO_GRUPOS_OPCOES,
      MODELO_ZONAS_ENTREGA,
      MODELO_PEDIDOS,
      MODELO_CLIENTES,
      MODELO_CONTADORES,
    );
    pedidos = modelo(MODELO_PEDIDOS);
    clientes = modelo(MODELO_CLIENTES);
    contadores = modelo(MODELO_CONTADORES);

    tokenAna = await lojaCompleta('ped-ana', 500);
    const tokenBeto = await lojaCompleta('ped-beto', 900);
    await painel.cadastrar('ped-cris');

    const adicionais = await criadoNoCardapio(
      grupoOpcoesSchema,
      tokenAna,
      '/grupos-opcoes',
      {
        nome: 'Adicionais',
        minimo: 0,
        maximo: 2,
        opcoes: [{ nome: 'Bacon', precoAdicional: 400, esgotada: false }],
      },
    );
    bacon = { grupoId: adicionais.id, opcaoId: adicionais.opcoes[0].id };
    burger = await produto(tokenAna, 'X-Burger', 2000, [adicionais.id]);
    refri = await produto(tokenAna, 'Refrigerante', 600);
    pizzaDeBeto = await produto(tokenBeto, 'Pizza', 4000);

    const notificador = app.get<NotificadorPedidos>(NOTIFICADOR_PEDIDOS, {
      strict: false,
    });
    aviso = jest.spyOn(notificador, 'pedidoRecebido');
  });

  beforeEach(async () => {
    await pedidos.deleteMany({});
    await clientes.deleteMany({});
    await contadores.deleteMany({});
    aviso.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('201', () => {
    it('Delivery: o pedido novo com o total do servidor e a taxa da zona do bairro (RF11, seção 5.2, RF17)', async () => {
      const pedido = await criado('lanche-ped-ana', entrada());

      expect(pedido).toEqual({
        numero: 1,
        status: 'novo',
        tipo: 'delivery',
        tokenAcompanhamento: expect.stringMatching(
          /^[A-Za-z0-9_-]{43}$/,
        ) as string,
        itens: [
          {
            produtoId: burger,
            nome: 'X-Burger',
            precoUnitario: 2000,
            quantidade: 2,
            observacao: 'sem cebola',
            opcoes: [
              {
                ...bacon,
                nomeGrupo: 'Adicionais',
                nome: 'Bacon',
                precoAdicional: 400,
              },
            ],
            total: 4800,
          },
        ],
        total: 5300,
        motivoCancelamento: null,
        previsaoEm: null,
        podeCancelar: true,
        pix: null,
      });
      const [documento] = await pedidos.find({}).lean();
      expect(documento).toMatchObject({
        numero: 1,
        subtotal: 4800,
        desconto: 0,
        taxaEntrega: 500,
        total: 5300,
        status: 'novo',
        historicoStatus: [{ status: 'novo', em: SABADO_19H30 }],
        previsaoEm: null,
        endereco: ENDERECO,
        // p20: a cópia da zona aplicada, como o lojista digitou.
        calculoEntrega: {
          modo: 'bairro',
          bairro: 'Centro',
          cidade: 'Santos',
          distanciaMetros: null,
          faixaTetoMetros: null,
          origemMedicao: null,
          pontoEntrega: null,
        },
        formaPagamento: 'cartao_entrega',
        trocoPara: null,
        tokenAcompanhamento: pedido.tokenAcompanhamento,
      });
    });

    it.each(['123', 'S/N'])(
      'RF16 (B78): Delivery com número %s grava o endereço como veio',
      async (numero) => {
        await criado(
          'lanche-ped-ana',
          entrada({
            entrega: {
              tipo: 'delivery',
              taxaEsperada: 500,
              endereco: { ...ENDERECO, numero },
            },
          }),
        );
        const [documento] = await pedidos.find({}).lean();
        expect(documento).toMatchObject({ endereco: { numero } });
      },
    );

    it('RF05 e RF06 (E2-8): Retirada com Dinheiro e troco, sem configuração da loja', async () => {
      const pedido = await criado(
        'lanche-ped-ana',
        entrada({
          entrega: RETIRADA,
          pagamento: { forma: 'dinheiro', trocoPara: 4800 },
        }),
      );

      expect(pedido).toMatchObject({ tipo: 'retirada', total: 4800 });
      expect(await pedidos.findOne({}).lean()).toMatchObject({
        taxaEntrega: 0,
        endereco: null,
        formaPagamento: 'dinheiro',
        trocoPara: 4800,
      });
    });

    it('RF05 e RF06 (E2-8): Delivery com Dinheiro sem troco, e Retirada com Cartão na Entrega', async () => {
      await criado(
        'lanche-ped-ana',
        entrada({ pagamento: { forma: 'dinheiro', trocoPara: null } }),
      );
      await criado('lanche-ped-ana', entrada({ entrega: RETIRADA }));

      expect(
        await pedidos
          .find({}, { tipo: 1, formaPagamento: 1, _id: 0 })
          .sort({ numero: 1 })
          .lean(),
      ).toEqual([
        { tipo: 'delivery', formaPagamento: 'dinheiro' },
        { tipo: 'retirada', formaPagamento: 'cartao_entrega' },
      ]);
    });

    it('RF17: token diferente a cada pedido', async () => {
      const primeiro = await criado('lanche-ped-ana', entrada());
      const segundo = await criado('lanche-ped-ana', entrada());

      expect(segundo.tokenAcompanhamento).not.toBe(
        primeiro.tokenAcompanhamento,
      );
      expect(segundo.numero).toBe(2);
    });

    it('RF04 e RF16: cliente criado no primeiro pedido e atualizado no segundo, sem repetir o endereço', async () => {
      await criado('lanche-ped-ana', entrada());
      const depois = new Date(SABADO_19H30.getTime() + 60_000);
      relogio.avancar(60_000);
      try {
        await criado(
          'lanche-ped-ana',
          entrada({
            cliente: { nome: 'Carla Souza', whatsapp: '13999990000' },
            entrega: {
              tipo: 'delivery',
              taxaEsperada: 500,
              endereco: { ...ENDERECO, pontoReferencia: 'Portão azul' },
            },
          }),
        );
      } finally {
        relogio.avancar(-60_000);
      }

      const lista = await clientes.find({}).lean();
      expect(lista).toHaveLength(1);
      expect(lista[0]).toMatchObject({
        nome: 'Carla Souza',
        whatsapp: '13999990000',
        totalPedidos: 2,
        ultimoPedidoEm: depois,
        enderecos: [
          expect.objectContaining({ cep: ENDERECO.cep, pontoReferencia: null }),
        ],
      });
      const doPedido = await pedidos.find({}).lean();
      expect(doPedido.map((p) => p.clienteId.toHexString())).toEqual([
        lista[0]._id.toHexString(),
        lista[0]._id.toHexString(),
      ]);
    });

    it('RF09: o notificador é chamado uma vez, depois da transação, com o pedido gravado', async () => {
      const gravadoQuandoAvisou: Promise<number>[] = [];
      aviso.mockImplementationOnce(() => {
        gravadoQuandoAvisou.push(pedidos.countDocuments());
      });

      const pedido = await criado('lanche-ped-ana', entrada());

      expect(aviso).toHaveBeenCalledTimes(1);
      expect(aviso.mock.calls[0][1]).toMatchObject({
        numero: 1,
        tokenAcompanhamento: pedido.tokenAcompanhamento,
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
      });
      expect(await Promise.all(gravadoQuandoAvisou)).toEqual([1]);
    });
  });

  describe('RNF10: idempotência', () => {
    it('a mesma chave duas vezes: 201 com o mesmo pedido, um documento, um aviso', async () => {
      const corpo = entrada();
      const primeiro = await criado('lanche-ped-ana', corpo);

      expect(
        await criado('lanche-ped-ana', {
          ...corpo,
          cliente: { nome: 'Outra Pessoa', whatsapp: '13988887777' },
        }),
      ).toEqual(primeiro);
      expect(await pedidos.countDocuments()).toBe(1);
      expect(await clientes.countDocuments()).toBe(1);
      expect(aviso).toHaveBeenCalledTimes(1);
    });

    it('a mesma chave depois que a loja pausou ainda devolve o pedido já criado', async () => {
      const corpo = entrada();
      const primeiro = await criado('lanche-ped-ana', corpo);
      await noPainel('patch', '/api/painel/loja/pausada', tokenAna, {
        pausada: true,
      }).expect(200);
      try {
        expect(await criado('lanche-ped-ana', corpo)).toEqual(primeiro);
      } finally {
        await noPainel('patch', '/api/painel/loja/pausada', tokenAna, {
          pausada: false,
        }).expect(200);
      }
    });

    it('duas requisições simultâneas com a mesma chave criam um pedido só, e o número não é consumido', async () => {
      const corpo = entrada();

      const [a, b] = await Promise.all([
        criado('lanche-ped-ana', corpo),
        criado('lanche-ped-ana', corpo),
      ]);

      expect(b).toEqual(a);
      expect(await pedidos.countDocuments()).toBe(1);
      expect(aviso).toHaveBeenCalledTimes(1);
      expect((await criado('lanche-ped-ana', entrada())).numero).toBe(2);
    });
  });

  describe('número sequencial por loja (seção 6)', () => {
    it('10 pedidos simultâneos na mesma loja recebem os números 1 a 10', async () => {
      const numeros = await Promise.all(
        Array.from(
          { length: 10 },
          async () => (await criado('lanche-ped-ana', entrada())).numero,
        ),
      );

      expect([...numeros].sort((x, y) => x - y)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      ]);
      expect(await pedidos.countDocuments()).toBe(10);
    });

    it('outra loja começa no 1', async () => {
      await criado('lanche-ped-ana', entrada());
      await criado('lanche-ped-ana', entrada());

      const deBeto = await criado(
        'lanche-ped-beto',
        entrada({
          itens: [
            {
              produtoId: pizzaDeBeto,
              quantidade: 1,
              observacao: null,
              opcoes: [],
              precoUnitarioEsperado: 4000,
            },
          ],
          entrega: { tipo: 'delivery', endereco: ENDERECO, taxaEsperada: 900 },
        }),
      );

      expect(deBeto).toMatchObject({ numero: 1, total: 4900 });
    });
  });

  describe('erros (seção 5.6): nenhum grava pedido, cliente nem contador', () => {
    it('400 VALIDACAO: corpo fora do contrato', async () => {
      const erro = erroDa(
        await enviar('lanche-ped-ana', { ...entrada(), itens: [] }),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map((d) => d.campo)).toContain('itens');
      await nadaGravado();
    });

    it('400 VALIDACAO: total acima do valor máximo, no campo itens', async () => {
      const caro = await produto(tokenAna, 'Banquete', 999999);
      const item = {
        produtoId: caro,
        quantidade: 99,
        observacao: null,
        opcoes: [],
        precoUnitarioEsperado: 999999,
      };
      const erro = erroDa(
        await enviar(
          'lanche-ped-ana',
          entrada({ itens: Array.from({ length: 50 }, () => item) }),
        ),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes).toEqual([
        {
          campo: 'itens',
          mensagem: 'O valor do pedido é maior que o permitido.',
        },
      ]);
      await nadaGravado();
    });

    it('404 LOJA_NAO_ENCONTRADA: slug sem loja', async () => {
      erroDa(
        await enviar('lanche-ninguem', entrada()),
        404,
        'LOJA_NAO_ENCONTRADA',
      );
      await nadaGravado();
    });

    it('RF24: pausar a loja faz o pedido seguinte responder 409 LOJA_INDISPONIVEL', async () => {
      await noPainel('patch', '/api/painel/loja/pausada', tokenAna, {
        pausada: true,
      }).expect(200);
      try {
        const erro = erroDa(
          await enviar('lanche-ped-ana', entrada()),
          409,
          'LOJA_INDISPONIVEL',
        );
        expect(erro.mensagem).toBe('A loja pausou o recebimento de pedidos.');
      } finally {
        await noPainel('patch', '/api/painel/loja/pausada', tokenAna, {
          pausada: false,
        }).expect(200);
      }
      await nadaGravado();
    });

    it('RF33, RF14: loja bloqueada responde 409 LOJA_INDISPONIVEL sem dizer a causa; o pedido já criado não muda', async () => {
      await criado('lanche-ped-ana', entrada());
      const antes = await pedidos.find().lean();
      const lojas = modelo<DocumentoLoja>(MODELO_LOJAS);
      await lojas.updateOne(
        { slug: 'lanche-ped-ana' },
        { situacao: 'bloqueada' },
      );
      try {
        const erro = erroDa(
          await enviar('lanche-ped-ana', entrada()),
          409,
          'LOJA_INDISPONIVEL',
        );
        expect(erro.mensagem).toBe(
          'Esta loja não está recebendo pedidos no momento.',
        );
      } finally {
        await lojas.updateOne(
          { slug: 'lanche-ped-ana' },
          { situacao: 'teste' },
        );
      }
      expect(await pedidos.find().lean()).toEqual(antes);
    });

    it('E2-9: loja sem endereço responde 409 LOJA_INDISPONIVEL', async () => {
      const erro = erroDa(
        await enviar('lanche-ped-cris', entrada({ entrega: RETIRADA })),
        409,
        'LOJA_INDISPONIVEL',
      );
      expect(erro.mensagem).toBe('A loja ainda não está recebendo pedidos.');
      await nadaGravado();
    });

    it('RF20: fora do horário, 409 LOJA_INDISPONIVEL com a próxima abertura', async () => {
      relogio.avancar(QUATRO_HORAS);
      try {
        const erro = erroDa(
          await enviar('lanche-ped-ana', entrada({ entrega: RETIRADA })),
          409,
          'LOJA_INDISPONIVEL',
        );
        expect(erro.mensagem).toBe(
          'A loja está fechada agora. Abre sábado às 18:00.',
        );
      } finally {
        relogio.avancar(-QUATRO_HORAS);
      }
      await nadaGravado();
    });

    it.each(['12A', 's/n', 'Km 5', '', '12345678901'])(
      'RF16 (B78): número "%s" no endereço do Delivery responde 400 VALIDACAO em entrega.endereco.numero',
      async (numero) => {
        const erro = erroDa(
          await enviar(
            'lanche-ped-ana',
            entrada({
              entrega: {
                tipo: 'delivery',
                taxaEsperada: 500,
                endereco: { ...ENDERECO, numero },
              },
            }),
          ),
          400,
          'VALIDACAO',
        );
        expect(erro.detalhes.map((d) => d.campo)).toEqual([
          'entrega.endereco.numero',
        ]);
        await nadaGravado();
      },
    );

    it('RF20: bairro sem zona responde 422 BAIRRO_NAO_ATENDIDO no campo do bairro', async () => {
      const erro = erroDa(
        await enviar(
          'lanche-ped-ana',
          entrada({
            entrega: {
              tipo: 'delivery',
              taxaEsperada: 500,
              endereco: { ...ENDERECO, bairro: 'Gonzaga' },
            },
          }),
        ),
        422,
        'BAIRRO_NAO_ATENDIDO',
      );
      expect(erro.detalhes.map((d) => d.campo)).toEqual([
        'entrega.endereco.bairro',
      ]);
      await nadaGravado();
    });

    it('RNF08: precoUnitarioEsperado alterado nunca muda o valor gravado: 409 CARRINHO_DESATUALIZADO', async () => {
      const corpo = entrada();
      corpo.itens[0].precoUnitarioEsperado = 1;
      const erro = erroDa(
        await enviar('lanche-ped-ana', corpo),
        409,
        'CARRINHO_DESATUALIZADO',
      );
      expect(erro.detalhes).toEqual([
        {
          campo: 'itens.0',
          mensagem: 'O preço de X-Burger mudou de R$ 0,01 para R$ 24,00.',
        },
      ]);
      await nadaGravado();
    });

    it('RNF14: produto de outra loja responde 409 CARRINHO_DESATUALIZADO ("não está mais no cardápio")', async () => {
      const erro = erroDa(
        await enviar(
          'lanche-ped-ana',
          entrada({
            itens: [
              {
                produtoId: refri,
                quantidade: 1,
                observacao: null,
                opcoes: [],
                precoUnitarioEsperado: 600,
              },
              {
                produtoId: pizzaDeBeto,
                quantidade: 1,
                observacao: null,
                opcoes: [],
                precoUnitarioEsperado: 4000,
              },
            ],
          }),
        ),
        409,
        'CARRINHO_DESATUALIZADO',
      );
      expect(erro.detalhes).toEqual([
        { campo: 'itens.1', mensagem: 'Este item não está mais no cardápio.' },
      ]);
      await nadaGravado();
    });

    it('RF25 e E2-5: no Delivery, subtotal abaixo do mínimo responde quanto falta; na Retirada, o mesmo subtotal cria o pedido', async () => {
      const regras = (pedidoMinimo: number) =>
        noPainel('put', '/api/painel/loja/regras-pedido', tokenAna, {
          pedidoMinimo,
          tempoEstimadoEntregaMinutos: null,
          tempoEstimadoRetiradaMinutos: null,
        }).expect(200);
      await regras(5000);
      try {
        const erro = erroDa(
          await enviar('lanche-ped-ana', entrada()),
          422,
          'PEDIDO_MINIMO_NAO_ATINGIDO',
        );
        expect(erro.mensagem).toBe(
          'Faltam R$ 2,00 para o pedido mínimo de R$ 50,00.',
        );
        await nadaGravado();

        expect(
          (await criado('lanche-ped-ana', entrada({ entrega: RETIRADA })))
            .total,
        ).toBe(4800);
      } finally {
        await regras(0);
      }
    });

    it('RF18: cupom que a loja não tem responde 422 CUPOM_INVALIDO no campo cupom.codigo, sem criar pedido nem consumir número', async () => {
      const erro = erroDa(
        await enviar(
          'lanche-ped-ana',
          entrada({ cupom: { codigo: 'BEMVINDO', descontoEsperado: 500 } }),
        ),
        422,
        'CUPOM_INVALIDO',
      );
      expect(erro.mensagem).toBe('Cupom não encontrado.');
      expect(erro.detalhes.map((d) => d.campo)).toEqual(['cupom.codigo']);
      await nadaGravado();
    });

    it('seção 5.3: troco para menos que o total responde 422 TROCO_INSUFICIENTE no campo do troco', async () => {
      const erro = erroDa(
        await enviar(
          'lanche-ped-ana',
          entrada({ pagamento: { forma: 'dinheiro', trocoPara: 5299 } }),
        ),
        422,
        'TROCO_INSUFICIENTE',
      );
      expect(erro.detalhes.map((d) => d.campo)).toEqual([
        'pagamento.trocoPara',
      ]);
      await nadaGravado();
    });

    it('RF06, RF29 (seção 11.16, passo 8a): PIX com a loja sem o provedor conectado responde 409 PIX_INDISPONIVEL no campo pagamento.forma', async () => {
      const erro = erroDa(
        await enviar(
          'lanche-ped-ana',
          entrada({ pagamento: { forma: 'pix' } }),
        ),
        409,
        'PIX_INDISPONIVEL',
      );
      expect(erro.detalhes.map((d) => d.campo)).toEqual(['pagamento.forma']);
      await nadaGravado();
    });

    it('RNF08: a 11ª criação no minuto pelo mesmo IP responde 429 LIMITE_REQUISICOES', async () => {
      for (let i = 0; i < 10; i += 1) {
        expect((await enviar('lanche-ninguem', entrada())).status).toBe(404);
      }

      erroDa(
        await enviar('lanche-ped-ana', entrada()),
        429,
        'LIMITE_REQUISICOES',
      );
      await nadaGravado();
    });
  });
});
