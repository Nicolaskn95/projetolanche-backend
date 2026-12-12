import { AgendadorCancelamentoMemoria } from '../../../../../apoio/agendador-cancelamento.memoria';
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
import { CalcularEntregaRaio } from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/calcular-entrega-raio.caso-de-uso';
import { dadosZonaEntrega } from '../../../../../../src/modulos/entregas/dominio/zona-entrega';
import type {
  LojaParaPedido,
  LojasParaPedido,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-pedido.porta';
import type { ConfiguracaoPixParaCheckout } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/configuracao-pix-para-checkout.porta';
import { ChaveIdempotenciaJaUsada } from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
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
import { ConfiguracaoEntregaLojaMemoria } from '../../../../../apoio/configuracao-entrega-loja.memoria';
import { MedicaoRotaFalsa } from '../../../../../apoio/medicao-rota.falsa';
import { RepositorioZonasEntregaMemoria } from '../../../../../apoio/repositorio-zonas-entrega.memoria';
import {
  CUPOM_DE_TESTE,
  CuponsEmMemoria,
} from '../../../../../apoio/cupons-em-memoria';
import { ResolucaoTenantMemoria } from '../../../../../apoio/resolucao-tenant.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';
import { AgendadorMensagensMemoria } from '../../../../../apoio/agendador-mensagens.memoria';
import { AgendadorPixMemoria } from '../../../../../apoio/agendador-pix.memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { catalogoCom } from '../../../../../apoio/catalogo-provedores-pix';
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
  pedidoMinimo: 0,
  prazoAceiteMinutos: 15,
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
  entrega: { tipo: 'delivery', endereco: ENDERECO, taxaEsperada: 500 },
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
  let pixDaLoja: boolean;
  let plataformaLigada: boolean;
  let configuracaoPix: ConfiguracaoPixParaCheckout;
  let lojasConsultadas: TenantId[];
  let produtosDaLoja: Map<TenantId, ProdutoParaPedido[]>;
  let produtosPedidos: (readonly string[])[];
  let zonas: RepositorioZonasEntregaMemoria;
  let configuracaoEntrega: ConfiguracaoEntregaLojaMemoria;
  let rota: MedicaoRotaFalsa;
  let pedidos: RepositorioPedidosMemoria;
  let contadores: RepositorioContadoresMemoria;
  let clientes: RepositorioClientesMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let notificador: NotificadorPedidosMemoria;
  let criar: CriarPedido;
  let cancelamentos: AgendadorCancelamentoMemoria;
  let criarCom: (avisos: NotificadorPedidos) => CriarPedido;
  let conexoes: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let pagamentos: RepositorioPagamentosMemoria;
  let servicoPagamentos: ServicoPagamentosPix;
  let agendador: AgendadorPixMemoria;
  let mensagens: AgendadorMensagensMemoria;
  let cifrador: CifradorAesGcm;
  let cupons: CuponsEmMemoria;

  beforeEach(async () => {
    cupons = new CuponsEmMemoria();
    resolucao = new ResolucaoTenantMemoria();
    ana = resolucao.cadastrar('ana', 'aaaaaaaaaaaaaaaaaaaaaaaa');
    beto = resolucao.cadastrar('beto', 'bbbbbbbbbbbbbbbbbbbbbbbb');
    loja = RECEBENDO;
    pixDaLoja = false;
    plataformaLigada = true;
    lojasConsultadas = [];
    const lojas: LojasParaPedido = {
      obter: (tenantId) => {
        lojasConsultadas.push(tenantId);
        return Promise.resolve(loja);
      },
      pixDisponivel: (_tenantId, configuracaoPix) =>
        Promise.resolve(pixDaLoja && configuracaoPix.ativo),
    };
    configuracaoPix = {
      obter: () =>
        Promise.resolve({
          ativo: plataformaLigada,
          provedor: 'mercado_pago',
          exigeCpfPagador: false,
        }),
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
    configuracaoEntrega = new ConfiguracaoEntregaLojaMemoria();
    configuracaoEntrega.registrar(ana);
    configuracaoEntrega.registrar(beto);
    rota = new MedicaoRotaFalsa();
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
    cancelamentos = new AgendadorCancelamentoMemoria();
    cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    const relogio = new RelogioFixo(AGORA);
    servicoPagamentos = new ServicoPagamentosPix(
      new ServicoCredenciaisPix(
        conexoes,
        catalogoCom(provedor),
        cifrador,
        relogio,
      ),
      catalogoCom(provedor),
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
          cupons.servico,
          new TokensAleatoriosFalso('acompanhar'),
          relogio,
        ),
        avisos,
        servicoPagamentos,
        agendador,
        mensagens,
        cupons.servico,
        relogio,
        configuracaoPix,
        cancelamentos,
        configuracaoEntrega,
        new CalcularEntregaRaio(resolucao, configuracaoEntrega, rota, 1.3),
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

  it('RF37: o pedido que nasce novo grava o prazo de aceite da loja e o limite a partir da criação', async () => {
    await criar.executar('ana', entrada());

    expect(pedidos.pedidos[0]).toMatchObject({
      prazoAceiteMinutos: 15,
      limiteAceiteEm: new Date(AGORA.getTime() + 15 * 60_000),
      origemCancelamento: null,
      canceladoEm: null,
    });
  });

  it('RF37: Dinheiro agenda um só cancelamento automático, para o limite, depois da gravação, e a mesma chave de novo não agenda outro', async () => {
    cancelamentos.aoAgendar = () => expect(unidade.emAndamento).toBe(false);

    await criar.executar('ana', entrada());
    await criar.executar('ana', entrada());

    expect(cancelamentos.cancelamentos).toEqual([
      {
        tenantId: ana,
        pedidoId: pedidos.pedidos[0].id,
        limiteAceiteEm: new Date(AGORA.getTime() + 15 * 60_000),
        numeroPedido: 1,
      },
    ]);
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

  it('chave repetida sem pedido achado pela chave depois: o erro chega a quem chamou, sem nova tentativa', async () => {
    let gravacoes = 0;
    pedidos.aoGravar = () => {
      gravacoes += 1;
      throw new ChaveIdempotenciaJaUsada();
    };

    await expect(criar.executar('ana', entrada())).rejects.toBeInstanceOf(
      ChaveIdempotenciaJaUsada,
    );
    expect(gravacoes).toBe(1);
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
          taxaEsperada: 500,
          endereco: { ...ENDERECO, cidade: 'santos', bairro: 'CENTRO' },
        },
      }),
    );

    expect(resposta.total).toBe(3500);
  });

  describe('entrega por raio (RF05, RF16, RF20, seção 5.8; p9, p13, p20, p22, p23)', () => {
    const PONTO_LOJA = { latitude: -23.9535, longitude: -46.3322 };
    const PONTO = { latitude: -23.9608, longitude: -46.3336 };
    const FAIXAS = [
      { tetoMetros: 1000, taxa: 300 },
      { tetoMetros: 3000, taxa: 800 },
    ];
    const entradaNoRaio = (
      taxaEsperada: number,
      pontoEntrega = PONTO,
    ): CriarPedidoEntrada =>
      entrada({
        entrega: {
          tipo: 'delivery',
          endereco: ENDERECO,
          pontoEntrega,
          taxaEsperada,
        },
      });

    beforeEach(() => {
      configuracaoEntrega.registrar(ana, {
        modoEntrega: 'raio',
        pontoLoja: PONTO_LOJA,
        faixas: FAIXAS,
      });
      rota.metros = 1500;
    });

    it('grava a taxa da faixa, a fotografia do cálculo e o ponto no endereço do cliente', async () => {
      const resposta = await criar.executar('ana', entradaNoRaio(800));

      expect(resposta.total).toBe(3800);
      expect(pedidos.pedidos[0]).toMatchObject({
        taxaEntrega: 800,
        calculoEntrega: {
          modo: 'raio',
          bairro: null,
          cidade: null,
          distanciaMetros: 1500,
          faixaTetoMetros: 3000,
          origemMedicao: 'rota',
          pontoEntrega: PONTO,
        },
      });
      expect(clientes.clientes[0].enderecos).toEqual([
        { ...ENDERECO, pontoEntrega: PONTO },
      ]);
    });

    it('p9: com o serviço de rotas fora do ar, mede por contingência e grava a origem', async () => {
      rota.metros = null;

      await criar.executar('ana', entradaNoRaio(800));

      expect(pedidos.pedidos[0].calculoEntrega).toMatchObject({
        origemMedicao: 'contingencia',
        distanciaMetros: 1071,
        faixaTetoMetros: 3000,
      });
    });

    it('p23: taxa diferente da que o cliente viu recusa com os dois valores e não grava nada', async () => {
      const erro = await erroDe(criar.executar('ana', entradaNoRaio(300)));

      expect(erro.codigo).toBe('TAXA_ENTREGA_ALTERADA');
      expect(erro.message).toBe(
        'A taxa de entrega mudou de R$ 3,00 para R$ 8,00. Confira e finalize de novo.',
      );
      expect(contadores.valores.size).toBe(0);
      expect(pedidos.pedidos).toEqual([]);
      expect(clientes.clientes).toEqual([]);
    });

    it('p23 vale no modo bairro: o lojista mudou a taxa do bairro com o checkout aberto', async () => {
      configuracaoEntrega.registrar(ana);
      zonas.registros = [];
      await zonas.inserir(
        ana,
        dadosZonaEntrega({ cidade: 'Santos', bairro: 'Centro', taxa: 700 }),
      );

      expect((await erroDe(criar.executar('ana', entrada()))).message).toBe(
        'A taxa de entrega mudou de R$ 5,00 para R$ 7,00. Confira e finalize de novo.',
      );
    });

    it('p22: fora do raio, ENDERECO_FORA_DO_RAIO, sem gravar', async () => {
      const longe = { latitude: -23.5, longitude: -46.3 };

      const erro = await erroDe(
        criar.executar('ana', entradaNoRaio(800, longe)),
      );

      expect(erro.codigo).toBe('ENDERECO_FORA_DO_RAIO');
      expect(rota.chamadas).toBe(0);
      expect(pedidos.pedidos).toEqual([]);
    });

    it('S6-14: a loja no raio sem o ponto no pedido, e a loja no bairro com ponto, são MODO_ENTREGA_DIFERENTE', async () => {
      expect((await erroDe(criar.executar('ana', entrada()))).codigo).toBe(
        'MODO_ENTREGA_DIFERENTE',
      );
      expect(
        (await erroDe(criar.executar('beto', entradaNoRaio(800)))).codigo,
      ).toBe('MODO_ENTREGA_DIFERENTE');
      expect(rota.chamadas).toBe(0);
    });

    it('a loja indisponível vem antes de medir a rota', async () => {
      loja = { ...RECEBENDO, indisponibilidade: 'Fechada.' };

      expect(
        (await erroDe(criar.executar('ana', entradaNoRaio(800)))).codigo,
      ).toBe('LOJA_INDISPONIVEL');
      expect(rota.chamadas).toBe(0);
    });

    it('RNF10: a mesma chave de novo devolve o pedido sem medir nem conferir a taxa', async () => {
      const primeiro = await criar.executar('ana', entradaNoRaio(800));

      expect(await criar.executar('ana', entradaNoRaio(1))).toEqual(primeiro);
      expect(rota.chamadas).toBe(1);
      expect(pedidos.pedidos).toHaveLength(1);
    });

    it('S6-10: o endereço repetido troca o ponto salvo pelo do pedido mais recente', async () => {
      const outroPonto = { latitude: -23.9612, longitude: -46.3341 };
      await criar.executar('ana', entradaNoRaio(800));

      await criar.executar('ana', {
        ...entradaNoRaio(800, outroPonto),
        chaveIdempotencia: '8d0f7780-8536-41ef-a55c-f18d2a01bf08',
      });

      expect(clientes.clientes[0].enderecos).toEqual([
        { ...ENDERECO, pontoEntrega: outroPonto },
      ]);
    });

    it('Retirada com a loja no modo raio: sem medir rota e sem cálculo de entrega', async () => {
      await criar.executar('ana', entrada({ entrega: { tipo: 'retirada' } }));

      expect(rota.chamadas).toBe(0);
      expect(pedidos.pedidos[0]).toMatchObject({
        taxaEntrega: 0,
        calculoEntrega: null,
      });
    });

    it('loja removida da configuração de entrega ou no raio sem Ponto da loja: vale o modo bairro', async () => {
      configuracaoEntrega.registrar(ana, {
        modoEntrega: 'raio',
        pontoLoja: null,
        faixas: FAIXAS,
      });
      expect(
        (await erroDe(criar.executar('ana', entradaNoRaio(800)))).codigo,
      ).toBe('MODO_ENTREGA_DIFERENTE');
      expect(rota.chamadas).toBe(0);

      configuracaoEntrega.lojas.delete(ana);

      expect((await criar.executar('ana', entrada())).total).toBe(3500);
    });

    it('modo bairro: grava a cópia da zona, os campos do raio nulos e o endereço sem ponto', async () => {
      configuracaoEntrega.registrar(ana);

      await criar.executar('ana', entrada());

      expect(pedidos.pedidos[0].calculoEntrega).toEqual({
        modo: 'bairro',
        // Cópia da zona, como o lojista a digitou.
        bairro: ' centro ',
        cidade: 'SANTOS',
        distanciaMetros: null,
        faixaTetoMetros: null,
        origemMedicao: null,
        pontoEntrega: null,
      });
      expect(clientes.clientes[0].enderecos).toEqual([
        { ...ENDERECO, pontoEntrega: null },
      ]);
    });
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

  it('cupom null cria o pedido como sem cupom', async () => {
    const pedido = await criar.executar('ana', entrada({ cupom: null }));

    expect(pedido.total).toBe(3500);
    expect(pedidos.pedidos[0]).toMatchObject({ desconto: 0, cupom: null });
  });

  describe('cupom (RF18, seções 5.2, 5.5 e 11.29)', () => {
    const CUPOM = { cupom: { codigo: 'bemvindo', descontoEsperado: 500 } };
    let cupomId: string;

    const usosRealizados = () => cupons.usosRealizados(ana, cupomId);

    function nadaGravado(): void {
      expect(pedidos.pedidos).toEqual([]);
      expect(cupons.usos.usos).toEqual([]);
    }

    beforeEach(async () => {
      cupomId = (await cupons.cupons.inserir(ana, CUPOM_DE_TESTE)).id;
    });

    it('grava o desconto e a cópia do cupom, devolve o total reduzido e reserva o uso com o WhatsApp do pedido', async () => {
      const resposta = await criar.executar('ana', entrada(CUPOM));

      expect(resposta.total).toBe(3000);
      const [gravado] = pedidos.pedidos;
      expect(gravado).toMatchObject({
        desconto: 500,
        total: 3000,
        trocoPara: 5000,
        cupom: { cupomId, codigo: 'BEMVINDO' },
      });
      expect(await usosRealizados()).toBe(1);
      expect(cupons.usos.usos).toEqual([
        {
          tenantId: ana,
          cupomId,
          pedidoId: gravado.id,
          clienteWhatsapp: '13999990000',
          umUsoPorCliente: true,
        },
      ]);
    });

    it('a reserva acontece dentro da unidade de trabalho, depois do pedido', async () => {
      const dentro: string[] = [];
      pedidos.aoGravar = () => dentro.push(`pedido ${unidade.emAndamento}`);
      const reservar = cupons.servico.reservar.bind(cupons.servico);
      cupons.servico.reservar = (...args) => {
        dentro.push(`reserva ${unidade.emAndamento}`);
        return reservar(...args);
      };

      await criar.executar('ana', entrada(CUPOM));

      expect(dentro).toEqual(['pedido true', 'reserva true']);
    });

    it('troco comparado ao total com desconto', async () => {
      await criar.executar(
        'ana',
        entrada({
          ...CUPOM,
          pagamento: { forma: 'dinheiro', trocoPara: 3000 },
        }),
      );

      expect(pedidos.pedidos[0]).toMatchObject({
        trocoPara: 3000,
        total: 3000,
      });
    });

    it('pedido mínimo sobre o subtotal antes do desconto: subtotal igual ao mínimo, com cupom, é aceito', async () => {
      loja = { ...RECEBENDO, pedidoMinimo: 3000 };

      expect((await criar.executar('ana', entrada(CUPOM))).total).toBe(3000);
    });

    it.each([
      [
        'inexistente',
        { codigo: 'NADA', descontoEsperado: 500 },
        'Cupom não encontrado.',
      ],
      [
        'de outra loja',
        { codigo: 'BETO10', descontoEsperado: 500 },
        'Cupom não encontrado.',
      ],
    ])(
      'cupom %s: CUPOM_INVALIDO, sem gravar nem consumir o número',
      async (_caso, cupom, mensagem) => {
        await cupons.cupons.inserir(beto, {
          ...CUPOM_DE_TESTE,
          codigo: 'BETO10',
        });

        const erro = await erroDe(criar.executar('ana', entrada({ cupom })));

        expect(erro.codigo).toBe('CUPOM_INVALIDO');
        expect(erro.message).toBe(mensagem);
        expect(erro.detalhes).toEqual([{ campo: 'cupom.codigo', mensagem }]);
        nadaGravado();
        expect(contadores.valores.size).toBe(0);
      },
    );

    it.each([
      [
        'vencido',
        { validoAte: '2026-11-19' },
        'Este cupom venceu em 19/11/2026.',
      ],
      ['esgotado', { limiteUsos: 0 }, 'Este cupom esgotou.'],
      [
        'abaixo do mínimo',
        { subtotalMinimo: 3001 },
        'Este cupom vale para pedidos a partir de R$ 30,01. Faltam R$ 0,01.',
      ],
    ])(
      'aceite do RF18, cupom %s: CUPOM_INVALIDO com o motivo, sem criar pedido',
      async (_caso, campos, mensagem) => {
        await cupons.cupons.atualizar(ana, cupomId, {
          ...CUPOM_DE_TESTE,
          ...campos,
        });

        const erro = await erroDe(criar.executar('ana', entrada(CUPOM)));

        expect(erro.codigo).toBe('CUPOM_INVALIDO');
        expect(erro.message).toBe(mensagem);
        nadaGravado();
      },
    );

    it('seção 5.6: descontoEsperado diferente do calculado responde o que mudou, no campo cupom.descontoEsperado', async () => {
      const erro = await erroDe(
        criar.executar(
          'ana',
          entrada({ cupom: { codigo: 'BEMVINDO', descontoEsperado: 600 } }),
        ),
      );

      const mensagem =
        'O desconto do cupom BEMVINDO mudou de R$ 6,00 para R$ 5,00.';
      expect(erro.codigo).toBe('CUPOM_INVALIDO');
      expect(erro.detalhes).toEqual([
        { campo: 'cupom.descontoEsperado', mensagem },
      ]);
      nadaGravado();
    });

    it('um uso por cliente: o mesmo WhatsApp com uso reservado recebe "Você já usou este cupom."', async () => {
      await criar.executar('ana', entrada(CUPOM));

      const erro = await erroDe(
        criar.executar(
          'ana',
          entrada({
            ...CUPOM,
            chaveIdempotencia: '11111111-1111-4111-8111-111111111111',
          }),
        ),
      );

      expect(erro.message).toBe('Você já usou este cupom.');
      expect(pedidos.pedidos).toHaveLength(1);
    });

    it('reserva recusada na transação (cupom desativado no meio-tempo): CUPOM_INVALIDO no campo cupom.codigo e a unidade desfeita', async () => {
      const reservar = cupons.servico.reservar.bind(cupons.servico);
      cupons.servico.reservar = async (...args) => {
        await cupons.cupons.alterarAtivo(ana, cupomId, false);
        const resultado = await reservar(...args);
        pedidos.pedidos = []; // o banco desfaria o pedido junto com a transação
        return resultado;
      };

      const erro = await erroDe(criar.executar('ana', entrada(CUPOM)));

      expect(erro.codigo).toBe('CUPOM_INVALIDO');
      expect(erro.detalhes).toEqual([
        { campo: 'cupom.codigo', mensagem: 'Este cupom não está disponível.' },
      ]);
      expect(unidade.desfeitas).toBe(1);
      expect(cupons.usos.usos).toEqual([]);
      expect(notificador.recebidos).toEqual([]);
    });

    it('RNF10: a outra requisição com a mesma chave reservou antes; a recusa da reserva desta responde o pedido dela', async () => {
      // A outra transação confirma entre o passo 6a desta e a reserva dela (seção 11.29).
      const outra = await criar.executar('ana', entrada(CUPOM));
      const [pedidosDaOutra, usosDaOutra] = [pedidos.pedidos, cupons.usos.usos];
      pedidos.pedidos = [];
      cupons.usos.usos = [];
      const reservar = cupons.servico.reservar.bind(cupons.servico);
      cupons.servico.reservar = (...args) => {
        pedidos.pedidos = pedidosDaOutra;
        cupons.usos.usos = usosDaOutra;
        return reservar(...args);
      };

      expect(await criar.executar('ana', entrada(CUPOM))).toEqual(outra);
      expect(cupons.usos.usos).toHaveLength(1);
    });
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
      pixDaLoja = true;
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

    it('seção 11.29: com cupom, cobra o total com desconto e reserva o uso já no aguardando_pagamento', async () => {
      const { id } = await cupons.cupons.inserir(ana, CUPOM_DE_TESTE);

      await criar.executar(
        'ana',
        entrada({
          ...PIX,
          cupom: { codigo: 'BEMVINDO', descontoEsperado: 500 },
        }),
      );

      expect(provedor.cobrancas.map((c) => c.cobranca.valor)).toEqual([3000]);
      expect(pagamentos.pagamentos[0].valor).toBe(3000);
      expect(pedidos.pedidos[0].status).toBe('aguardando_pagamento');
      expect(await cupons.usosRealizados(ana, id)).toBe(1);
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
          cpfPagador: null,
          nomePagador: 'Carla',
        },
      ]);
    });

    describe('CPF do pagador (R5-5, S5-11)', () => {
      const CPF = '52998224725';
      const PIX_COM_CPF = { pagamento: { forma: 'pix', cpf: CPF } } as const;

      it('provedor que exige: o CPF segue até a cobrança e não fica em nenhum pedido nem pagamento', async () => {
        provedor.exigeCpfPagador = true;

        await criar.executar('ana', entrada(PIX_COM_CPF));

        expect(provedor.cobrancas[0].cobranca.cpfPagador).toBe(CPF);
        expect(JSON.stringify(pedidos.pedidos)).not.toContain(CPF);
        expect(JSON.stringify(pagamentos.pagamentos)).not.toContain(CPF);
      });

      it('provedor que exige e o CPF falta: CPF_PAGADOR_OBRIGATORIO, sem gravar nada', async () => {
        provedor.exigeCpfPagador = true;

        await expect(criar.executar('ana', entrada(PIX))).rejects.toMatchObject(
          { codigo: 'CPF_PAGADOR_OBRIGATORIO' },
        );
        expect(pedidos.pedidos).toEqual([]);
        expect(pagamentos.pagamentos).toEqual([]);
      });

      it('provedor que não exige: o CPF enviado não vai ao provedor', async () => {
        await criar.executar('ana', entrada(PIX_COM_CPF));

        expect(provedor.cobrancas[0].cobranca.cpfPagador).toBeNull();
      });
    });

    it('seção 5.1: o pedido aguardando pagamento não gera mensagem', async () => {
      await criar.executar('ana', entrada(PIX));

      expect(mensagens.mensagens).toEqual([]);
    });

    it('RF37: o pedido aguardando pagamento não agenda o cancelamento automático (o prazo conta da confirmação)', async () => {
      await criar.executar('ana', entrada(PIX));

      expect(cancelamentos.cancelamentos).toEqual([]);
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

    it('E6-11 (a): com o PIX da plataforma desligado, a loja conectada responde PIX_INDISPONIVEL, sem cobrar nem gravar; Dinheiro segue aceito', async () => {
      plataformaLigada = false;

      const erro = await erroDe(criar.executar('ana', entrada(PIX)));

      expect(erro.codigo).toBe('PIX_INDISPONIVEL');
      expect(provedor.cobrancas).toEqual([]);
      expect(pedidos.pedidos).toEqual([]);
      const dinheiro = await criar.executar(
        'ana',
        entrada({ chaveIdempotencia: 'outra-chave' }),
      );
      expect(dinheiro.status).toBe('novo');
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
