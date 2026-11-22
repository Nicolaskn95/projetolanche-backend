import { Logger } from '@nestjs/common';

import type {
  CriarPedidoEntrada,
  EnderecoEntrega,
} from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import type { TenantId } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { CardapioParaPedido } from '../../../../../../src/modulos/cardapio/aplicacao/portas/cardapio-para-pedido.porta';
import type { ProdutoParaPedido } from '../../../../../../src/modulos/cardapio/dominio/produto-para-pedido';
import { ServicoClientes } from '../../../../../../src/modulos/clientes/aplicacao/servico-clientes';
import { GerirZonasEntrega } from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/gerir-zonas-entrega.caso-de-uso';
import { dadosZonaEntrega } from '../../../../../../src/modulos/entregas/dominio/zona-entrega';
import type {
  LojaParaPedido,
  LojasParaPedido,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-pedido.porta';
import { CriarPedido } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/criar-pedido.caso-de-uso';
import { GravacaoPedido } from '../../../../../../src/modulos/pedidos/aplicacao/gravacao-pedido';
import type { NotificadorPedidos } from '../../../../../../src/modulos/pedidos/aplicacao/portas/notificador-pedidos.porta';
import { NotificadorPedidosSocketio } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/notificador-pedidos.socketio';
import { EmissorTempoRealMemoria } from '../../../../../apoio/emissor-tempo-real.memoria';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import {
  NotificadorPedidosMemoria,
  RepositorioContadoresMemoria,
  RepositorioPedidosMemoria,
  TokensAleatoriosFalso,
} from '../../../../../apoio/pedidos-em-memoria';
import { RepositorioClientesMemoria } from '../../../../../apoio/repositorio-clientes.memoria';
import { RepositorioZonasEntregaMemoria } from '../../../../../apoio/repositorio-zonas-entrega.memoria';
import { ResolucaoTenantMemoria } from '../../../../../apoio/resolucao-tenant.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const AGORA = new Date('2026-11-20T22:00:00.000Z');
const ENDERECO: EnderecoEntrega = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};
const LANCHE: ProdutoParaPedido = {
  id: 'p-lanche',
  nome: 'X-Burger',
  preco: 1500,
  esgotado: false,
  categoriaAtiva: true,
  grupos: [],
};
const RECEBENDO: LojaParaPedido = {
  indisponibilidade: null,
  pixDisponivel: false,
  pedidoMinimo: 0,
  tempoEstimadoEntregaMinutos: null,
  tempoEstimadoRetiradaMinutos: null,
};

const entrada = (
  campos: Partial<CriarPedidoEntrada> = {},
): CriarPedidoEntrada => ({
  chaveIdempotencia: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  cliente: { nome: 'Carla', whatsapp: '13999990000' },
  itens: [
    {
      produtoId: 'p-lanche',
      quantidade: 2,
      observacao: 'sem cebola',
      opcoes: [],
      precoUnitarioEsperado: 1500,
    },
  ],
  entrega: { tipo: 'delivery', endereco: ENDERECO },
  pagamento: { forma: 'dinheiro', trocoPara: 5000 },
  ...campos,
});

async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
  const erro: unknown = await promessa.catch((e: unknown) => e);
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return erro as ErroAplicacao;
}

describe('CriarPedido (ARQUITETURA.md, seção 11.10)', () => {
  let resolucao: ResolucaoTenantMemoria;
  let ana: TenantId;
  let beto: TenantId;
  let loja: LojaParaPedido;
  let lojasConsultadas: TenantId[];
  let produtosDaLoja: Map<TenantId, ProdutoParaPedido[]>;
  let produtosPedidos: (readonly string[])[];
  let zonas: RepositorioZonasEntregaMemoria;
  let pedidos: RepositorioPedidosMemoria;
  let contadores: RepositorioContadoresMemoria;
  let clientes: RepositorioClientesMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let notificador: NotificadorPedidosMemoria;
  let criar: CriarPedido;
  let criarCom: (avisos: NotificadorPedidos) => CriarPedido;

  beforeEach(async () => {
    resolucao = new ResolucaoTenantMemoria();
    ana = resolucao.cadastrar('ana', 'aaaaaaaaaaaaaaaaaaaaaaaa');
    beto = resolucao.cadastrar('beto', 'bbbbbbbbbbbbbbbbbbbbbbbb');
    loja = RECEBENDO;
    lojasConsultadas = [];
    const lojas: LojasParaPedido = {
      obter: (tenantId) => {
        lojasConsultadas.push(tenantId);
        return Promise.resolve(loja);
      },
    };
    produtosDaLoja = new Map([[ana, [LANCHE]]]);
    produtosPedidos = [];
    const cardapio: CardapioParaPedido = {
      obterProdutos: (tenantId, ids) => {
        produtosPedidos.push(ids);
        return Promise.resolve(
          (produtosDaLoja.get(tenantId) ?? []).filter((p) =>
            ids.includes(p.id),
          ),
        );
      },
    };
    zonas = new RepositorioZonasEntregaMemoria();
    await zonas.inserir(
      ana,
      dadosZonaEntrega({ cidade: 'SANTOS', bairro: ' centro ', taxa: 500 }),
    );
    pedidos = new RepositorioPedidosMemoria();
    contadores = new RepositorioContadoresMemoria();
    clientes = new RepositorioClientesMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    notificador = new NotificadorPedidosMemoria();
    criarCom = (avisos) =>
      new CriarPedido(
        resolucao,
        pedidos,
        lojas,
        new GerirZonasEntrega(zonas),
        cardapio,
        new GravacaoPedido(
          unidade,
          contadores,
          new ServicoClientes(clientes),
          pedidos,
          new TokensAleatoriosFalso('acompanhar'),
          new RelogioFixo(AGORA),
        ),
        avisos,
      );
    criar = criarCom(notificador);
  });

  it('RNF02: o emissor do tempo real que lança não muda a resposta nem desfaz a gravação', async () => {
    const esperado = await criarCom(notificador).executar('ana', entrada());
    pedidos.pedidos = [];
    contadores.valores.clear();
    const emissor = new EmissorTempoRealMemoria();
    emissor.falhar = true;
    Logger.overrideLogger(new RegistroFalso());

    try {
      const resposta = await criarCom(
        new NotificadorPedidosSocketio(emissor),
      ).executar('ana', entrada());

      expect(resposta).toEqual(esperado);
      expect(pedidos.pedidos).toHaveLength(1);
    } finally {
      Logger.overrideLogger(false);
    }
  });

  it('cria o pedido novo da loja do slug e devolve a visão do cliente (RF17)', async () => {
    expect(await criar.executar('ana', entrada())).toEqual({
      numero: 1,
      status: 'novo',
      tipo: 'delivery',
      tokenAcompanhamento: 'acompanhar-1',
      itens: [
        {
          produtoId: 'p-lanche',
          nome: 'X-Burger',
          precoUnitario: 1500,
          quantidade: 2,
          observacao: 'sem cebola',
          opcoes: [],
          total: 3000,
        },
      ],
      total: 3500,
      motivoCancelamento: null,
      previsaoEm: null,
      podeCancelar: true,
      pix: null,
    });
    expect(lojasConsultadas).toEqual([ana]);
    expect(produtosPedidos).toEqual([['p-lanche']]);
  });

  it('grava o número, o cliente e o pedido com o que o servidor calculou (RF04, RF11, seção 5.2)', async () => {
    await criar.executar('ana', entrada());

    const [cliente] = clientes.clientes;
    expect(cliente).toMatchObject({
      tenantId: ana,
      nome: 'Carla',
      whatsapp: '13999990000',
      enderecos: [ENDERECO],
      totalPedidos: 1,
      ultimoPedidoEm: AGORA,
    });
    expect(pedidos.pedidos).toEqual([
      expect.objectContaining({
        tenantId: ana,
        numero: 1,
        clienteId: cliente.id,
        cliente: { nome: 'Carla', whatsapp: '13999990000' },
        endereco: ENDERECO,
        subtotal: 3000,
        desconto: 0,
        taxaEntrega: 500,
        total: 3500,
        formaPagamento: 'dinheiro',
        trocoPara: 5000,
        historicoStatus: [{ status: 'novo', em: AGORA }],
        tokenAcompanhamento: 'acompanhar-1',
        chaveIdempotencia: entrada().chaveIdempotencia,
      }),
    ]);
  });

  it('número, cliente e pedido são gravados dentro da unidade de trabalho; o aviso, depois dela (RF09)', async () => {
    const dentro: string[] = [];
    contadores.aoGravar = () => dentro.push(`contador ${unidade.emAndamento}`);
    clientes.aoGravar = () => dentro.push(`cliente ${unidade.emAndamento}`);
    pedidos.aoGravar = () => dentro.push(`pedido ${unidade.emAndamento}`);
    notificador.aoAvisar = () => dentro.push(`aviso ${unidade.emAndamento}`);

    await criar.executar('ana', entrada());

    expect(dentro).toEqual([
      'contador true',
      'cliente true',
      'pedido true',
      'aviso false',
    ]);
  });

  it('RF09: avisa uma vez, com o pedido gravado', async () => {
    await criar.executar('ana', entrada());

    const { tenantId, ...gravado } = pedidos.pedidos[0];
    expect(notificador.recebidos).toEqual([gravado]);
    expect(notificador.lojasAvisadas).toEqual([tenantId]);
  });

  it('RNF10: a mesma chave de novo devolve o mesmo pedido, sem gravar, conferir nem avisar de novo', async () => {
    const primeiro = await criar.executar('ana', entrada());
    loja = {
      ...RECEBENDO,
      indisponibilidade: 'A loja pausou o recebimento de pedidos.',
    };
    produtosDaLoja.set(ana, []);

    expect(
      await criar.executar(
        'ana',
        entrada({ cliente: { nome: 'Outro', whatsapp: '13988887777' } }),
      ),
    ).toEqual(primeiro);
    expect(pedidos.pedidos).toHaveLength(1);
    expect(clientes.clientes).toHaveLength(1);
    expect(contadores.valores.get(ana)).toBe(1);
    expect(notificador.recebidos).toHaveLength(1);
    expect(lojasConsultadas).toEqual([ana]);
  });

  it('RNF10: a outra requisição com a mesma chave gravou antes; responde o pedido dela, sem avisar', async () => {
    const outra = await criar.executar('ana', entrada());
    const gravado = pedidos.pedidos;
    pedidos.pedidos = [];
    let primeiraBusca = true;
    const buscar = pedidos.buscarPorChave.bind(pedidos);
    pedidos.buscarPorChave = (tenantId, chave) => {
      if (primeiraBusca) {
        primeiraBusca = false;
        pedidos.pedidos = gravado;
        return Promise.resolve(null);
      }
      return buscar(tenantId, chave);
    };

    expect(await criar.executar('ana', entrada())).toEqual(outra);
    expect(pedidos.pedidos).toHaveLength(1);
    expect(notificador.recebidos).toHaveLength(1);
  });

  it('RNF14: a mesma chave em outra loja é outro pedido, com a numeração dela', async () => {
    produtosDaLoja.set(beto, [LANCHE]);
    await criar.executar('ana', entrada());

    const deBeto = await criar.executar(
      'beto',
      entrada({ entrega: { tipo: 'retirada' } }),
    );

    expect(deBeto).toMatchObject({ numero: 1, tipo: 'retirada', total: 3000 });
    expect(pedidos.pedidos.map((p) => p.tenantId)).toEqual([ana, beto]);
  });

  it('Retirada: não procura zona e não guarda endereço no cliente (RF05)', async () => {
    const buscarPorLugar = jest.spyOn(zonas, 'buscarPorLugar');

    await criar.executar('ana', entrada({ entrega: { tipo: 'retirada' } }));

    expect(buscarPorLugar).not.toHaveBeenCalled();
    expect(pedidos.pedidos[0]).toMatchObject({
      endereco: null,
      taxaEntrega: 0,
    });
    expect(clientes.clientes[0].enderecos).toEqual([]);
  });

  it('Delivery: a zona é a da cidade e do bairro do endereço, normalizados (RF11)', async () => {
    const resposta = await criar.executar(
      'ana',
      entrada({
        entrega: {
          tipo: 'delivery',
          endereco: { ...ENDERECO, cidade: 'santos', bairro: 'CENTRO' },
        },
      }),
    );

    expect(resposta.total).toBe(3500);
  });

  it.each([
    [
      'LOJA_INDISPONIVEL',
      () => {
        loja = { ...RECEBENDO, indisponibilidade: 'Fechada.' };
      },
    ],
    [
      'BAIRRO_NAO_ATENDIDO',
      () => {
        zonas.registros = [];
      },
    ],
    [
      'CARRINHO_DESATUALIZADO',
      () => {
        produtosDaLoja.set(ana, []);
      },
    ],
    [
      'PEDIDO_MINIMO_NAO_ATINGIDO',
      () => {
        loja = { ...RECEBENDO, pedidoMinimo: 5000 };
      },
    ],
  ])(
    '%s: não grava número, cliente nem pedido, e não avisa',
    async (codigo, preparar) => {
      preparar();

      expect((await erroDe(criar.executar('ana', entrada()))).codigo).toBe(
        codigo,
      );
      expect(contadores.valores.size).toBe(0);
      expect(clientes.clientes).toEqual([]);
      expect(pedidos.pedidos).toEqual([]);
      expect(notificador.recebidos).toEqual([]);
    },
  );

  it('RF29, seção 11.16: PIX com a loja sem o provedor conectado responde PIX_INDISPONIVEL, sem gravar nem consumir o número', async () => {
    const erro = await erroDe(
      criar.executar('ana', entrada({ pagamento: { forma: 'pix' } })),
    );

    expect(erro.codigo).toBe('PIX_INDISPONIVEL');
    expect(erro.detalhes.map((d) => d.campo)).toEqual(['pagamento.forma']);
    expect(pedidos.pedidos).toHaveLength(0);
    expect(contadores.valores.size).toBe(0);
    expect(notificador.recebidos).toHaveLength(0);
  });

  it('slug sem loja: LOJA_NAO_ENCONTRADA', async () => {
    expect((await erroDe(criar.executar('ninguem', entrada()))).codigo).toBe(
      'LOJA_NAO_ENCONTRADA',
    );
  });

  it('falha na gravação que não é a chave repetida chega a quem chamou, sem aviso', async () => {
    const falha = new Error('banco fora do ar');
    contadores.aoGravar = () => {
      throw falha;
    };

    await expect(criar.executar('ana', entrada())).rejects.toBe(falha);
    expect(notificador.recebidos).toEqual([]);
  });
});
