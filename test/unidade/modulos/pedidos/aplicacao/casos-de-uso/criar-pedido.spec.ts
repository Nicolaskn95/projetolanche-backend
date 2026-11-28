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
import { AgendadorMensagensMemoria } from '../../../../../apoio/agendador-mensagens.memoria';
import { AgendadorPixMemoria } from '../../../../../apoio/agendador-pix.memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { ProvedorPixFalso } from '../../../../../apoio/provedor-pix.falso';
import { RepositorioLojasMemoria } from '../../../../../apoio/repositorio-lojas.memoria';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';
import { CifradorAesGcm } from '../../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { ServicoCredenciaisPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-pagamentos-pix';
import { ProvedorIndisponivel } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';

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
  nome: 'Lanche Ana',
  slug: 'ana',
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
  let conexoes: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let pagamentos: RepositorioPagamentosMemoria;
  let servicoPagamentos: ServicoPagamentosPix;
  let agendador: AgendadorPixMemoria;
  let mensagens: AgendadorMensagensMemoria;
  let cifrador: CifradorAesGcm;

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
    conexoes = new RepositorioLojasMemoria();
    conexoes.lojas = [{ id: ana } as never, { id: beto } as never];
    provedor = new ProvedorPixFalso();
    pagamentos = new RepositorioPagamentosMemoria();
    agendador = new AgendadorPixMemoria();
    mensagens = new AgendadorMensagensMemoria();
    cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    const relogio = new RelogioFixo(AGORA);
    servicoPagamentos = new ServicoPagamentosPix(
      new ServicoCredenciaisPix(conexoes, provedor, cifrador, relogio),
      provedor,
      conexoes,
      pagamentos,
      relogio,
    );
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
          servicoPagamentos,
          new TokensAleatoriosFalso('acompanhar'),
          relogio,
        ),
        avisos,
        servicoPagamentos,
        agendador,
        mensagens,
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

  it('RF07: Dinheiro agenda uma mensagem de novo, depois da gravação, e a mesma chave de novo não agenda outra', async () => {
    await criar.executar('ana', entrada());
    await criar.executar('ana', entrada());

    expect(mensagens.mensagens).toEqual([
      {
        tenantId: pedidos.pedidos[0].tenantId,
        pedidoId: pedidos.pedidos[0].id,
        status: 'novo',
        numeroPedido: 1,
      },
    ]);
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

  it('B38, seção 11.32: pedido com cupom responde CUPOM_INVALIDO no campo cupom.codigo, sem gravar nem consumir o número', async () => {
    const erro = await erroDe(
      criar.executar(
        'ana',
        entrada({ cupom: { codigo: 'BEMVINDO', descontoEsperado: 500 } }),
      ),
    );

    expect(erro.codigo).toBe('CUPOM_INVALIDO');
    expect(erro.message).toBe('Cupom não encontrado.');
    expect(erro.detalhes).toEqual([
      { campo: 'cupom.codigo', mensagem: 'Cupom não encontrado.' },
    ]);
    expect(pedidos.pedidos).toHaveLength(0);
    expect(contadores.valores.size).toBe(0);
  });

  it('B38: cupom null cria o pedido como sem cupom', async () => {
    const pedido = await criar.executar('ana', entrada({ cupom: null }));

    expect(pedido.total).toBe(3500);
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

  describe('PIX (seção 11.16)', () => {
    const PIX = { pagamento: { forma: 'pix' } } as const;

    function conectar(tenantId = ana, idConta = 'conta-1'): void {
      conexoes.conectarPix(tenantId, {
        provedor: 'mercado_pago',
        idConta,
        tokenAcessoCifrado: cifrador.cifrar('acesso-1'),
        tokenRenovacaoCifrado: cifrador.cifrar('renovacao-1'),
        expiraEm: new Date('2027-05-20T00:00:00.000Z'),
        conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
        credenciaisRecusadasEm: null,
      });
    }

    function nadaGravado(): void {
      expect(contadores.valores.size).toBe(0);
      expect(clientes.clientes).toEqual([]);
      expect(pedidos.pedidos).toEqual([]);
      expect(pagamentos.pagamentos).toEqual([]);
      expect(conexoes.pedidosGravados.size).toBe(0);
      expect(agendador.expiracoes).toEqual([]);
      expect(notificador.recebidos).toEqual([]);
    }

    beforeEach(() => {
      loja = { ...RECEBENDO, pixDisponivel: true };
      conectar();
      provedor.aoCobrar = (cobranca) =>
        Promise.resolve({
          idExterno: '555',
          copiaECola: 'copia-e-cola',
          expiraEm: new Date(cobranca.expiraEm.getTime() - 1000),
        });
    });

    it('RF06: aguardando pagamento, com o Copia e Cola e a validade do pedido; o pagamento pendente com o total', async () => {
      const resposta = await criar.executar('ana', entrada(PIX));

      expect(resposta).toMatchObject({
        numero: 1,
        status: 'aguardando_pagamento',
        total: 3500,
        podeCancelar: true,
        pix: {
          copiaECola: 'copia-e-cola',
          expiraEm: '2026-11-20T22:30:00.000Z',
        },
      });
      expect(pedidos.pedidos[0]).toMatchObject({
        status: 'aguardando_pagamento',
        formaPagamento: 'pix',
        trocoPara: null,
        historicoStatus: [{ status: 'aguardando_pagamento', em: AGORA }],
      });
      expect(pagamentos.pagamentos).toEqual([
        {
          id: expect.any(String) as string,
          tenantId: ana,
          pedidoId: pedidos.pedidos[0].id,
          provedor: 'mercado_pago',
          idConta: 'conta-1',
          idExterno: '555',
          copiaECola: 'copia-e-cola',
          expiraEm: new Date('2026-11-20T22:30:00.000Z'),
          valor: 3500,
          situacao: 'pendente',
        },
      ]);
      expect(conexoes.pedidosGravados.get(ana)).toBe(1);
    });

    it('seção 11.16, passo 8b: cobra o total, com a descrição da loja e a chave <chave>-<total>', async () => {
      await criar.executar('ana', entrada(PIX));

      expect(provedor.cobrancas.map(({ cobranca }) => cobranca)).toEqual([
        {
          valor: 3500,
          descricao: 'Pedido na Lanche Ana',
          referencia: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
          chaveIdempotencia: '7c9e6679-7425-40de-944b-e07fc1f90ae7-3500',
          expiraEm: new Date('2026-11-20T22:30:00.000Z'),
        },
      ]);
    });

    it('seção 5.1: o pedido aguardando pagamento não gera mensagem', async () => {
      await criar.executar('ana', entrada(PIX));

      expect(mensagens.mensagens).toEqual([]);
    });

    it('RF10: não avisa o painel', async () => {
      await criar.executar('ana', entrada(PIX));

      expect(notificador.recebidos).toEqual([]);
      expect(notificador.atualizados).toEqual([]);
    });

    it('seção 5.4: agenda a expiração do pagamento até a validade, com o número do pedido', async () => {
      await criar.executar('ana', entrada(PIX));

      expect(agendador.expiracoes).toEqual([
        {
          tenantId: ana,
          pagamentoId: pagamentos.pagamentos[0].id,
          expiraEm: new Date('2026-11-20T22:30:00.000Z'),
          numeroPedido: 1,
        },
      ]);
    });

    it('RNF02: a cobrança antes da transação, o pagamento dentro dela e o agendamento depois', async () => {
      const ordem: string[] = [];
      const cobrar = provedor.aoCobrar;
      provedor.aoCobrar = (cobranca) => {
        ordem.push(`cobrança ${unidade.emAndamento}`);
        return cobrar(cobranca);
      };
      pedidos.aoGravar = () => ordem.push(`pedido ${unidade.emAndamento}`);
      pagamentos.aoGravar = () =>
        ordem.push(`pagamento ${unidade.emAndamento}`);
      agendador.aoAgendar = () =>
        ordem.push(`agendamento ${unidade.emAndamento}`);

      await criar.executar('ana', entrada(PIX));

      expect(ordem).toEqual([
        'cobrança false',
        'pedido true',
        'pagamento true',
        'agendamento false',
      ]);
    });

    it('seção 11.15: a loja desconectou entre a cobrança e a transação: PIX_INDISPONIVEL e a unidade desfeita', async () => {
      const cobrar = provedor.aoCobrar;
      provedor.aoCobrar = (cobranca) => {
        conexoes.conectarPix(ana, null);
        return cobrar(cobranca);
      };

      const erro = await erroDe(criar.executar('ana', entrada(PIX)));

      expect(erro.codigo).toBe('PIX_INDISPONIVEL');
      expect(unidade.desfeitas).toBe(1);
      expect(pagamentos.pagamentos).toEqual([]);
      expect(agendador.expiracoes).toEqual([]);
    });

    it('seção 11.15: a loja trocou de conta entre a cobrança e a transação: PIX_INDISPONIVEL e a unidade desfeita', async () => {
      const cobrar = provedor.aoCobrar;
      provedor.aoCobrar = (cobranca) => {
        conectar(ana, 'conta-2');
        return cobrar(cobranca);
      };

      expect((await erroDe(criar.executar('ana', entrada(PIX)))).codigo).toBe(
        'PIX_INDISPONIVEL',
      );
      expect(unidade.desfeitas).toBe(1);
      expect(agendador.expiracoes).toEqual([]);
    });

    it('RF29: loja sem conexão na cobrança: PIX_INDISPONIVEL, sem cobrar nem gravar', async () => {
      conexoes.conectarPix(ana, null);

      expect((await erroDe(criar.executar('ana', entrada(PIX)))).codigo).toBe(
        'PIX_INDISPONIVEL',
      );
      expect(provedor.cobrancas).toEqual([]);
      nadaGravado();
    });

    it('provedor fora: PROVEDOR_PIX_INDISPONIVEL, sem gravar nem consumir o número', async () => {
      provedor.aoCobrar = () => Promise.reject(new ProvedorIndisponivel());

      expect((await erroDe(criar.executar('ana', entrada(PIX)))).codigo).toBe(
        'PROVEDOR_PIX_INDISPONIVEL',
      );
      expect(unidade.desfeitas).toBe(0);
      nadaGravado();
    });

    it('RNF10: a mesma chave de novo devolve o mesmo pedido com o PIX, sem cobrar nem agendar de novo', async () => {
      const primeiro = await criar.executar('ana', entrada(PIX));

      expect(await criar.executar('ana', entrada(PIX))).toEqual(primeiro);
      expect(provedor.cobrancas).toHaveLength(1);
      expect(agendador.expiracoes).toHaveLength(1);
    });

    it('RNF10: com Dinheiro, a mesma chave de novo devolve o pedido sem consultar pagamento', async () => {
      loja = RECEBENDO;
      const primeiro = await criar.executar('ana', entrada());
      pagamentos.buscarPorPedido = () =>
        Promise.reject(new Error('não deveria consultar'));

      expect(await criar.executar('ana', entrada())).toEqual(primeiro);
    });

    it('E3-3: Dinheiro em loja conectada não cobra, não mexe na loja e avisa o painel', async () => {
      const resposta = await criar.executar('ana', entrada());

      expect(resposta).toMatchObject({ status: 'novo', pix: null });
      expect(provedor.cobrancas).toEqual([]);
      expect(conexoes.pedidosGravados.size).toBe(0);
      expect(notificador.recebidos).toHaveLength(1);
      expect(notificador.pagamentosAvisados).toEqual([null]);
    });

    it('o pagamento gravado que não é achado depois da transação é erro, sem agendar', async () => {
      pagamentos.buscarPorPedido = () => Promise.resolve(null);

      await expect(criar.executar('ana', entrada(PIX))).rejects.toThrow(
        'O pagamento gravado com o pedido não foi achado.',
      );
      expect(agendador.expiracoes).toEqual([]);
    });
  });
});
