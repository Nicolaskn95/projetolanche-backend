import { AgendadorCancelamentoMemoria } from '../../../../../apoio/agendador-cancelamento.memoria';
import { CifradorAesGcm } from '../../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { ServicoCredenciaisPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-pagamentos-pix';
import type { PagamentoPixNovo } from '../../../../../../src/modulos/pagamentos/dominio/pagamento-pix';
import { ConfirmarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/confirmar-pagamento-pix.caso-de-uso';
import { ProcessarNotificacaoPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/processar-notificacao-pagamento-pix.caso-de-uso';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import {
  NotificadorPedidosMemoria,
  RepositorioPedidosMemoria,
} from '../../../../../apoio/pedidos-em-memoria';
import { AgendadorMensagensMemoria } from '../../../../../apoio/agendador-mensagens.memoria';
import { AgendadorPixMemoria } from '../../../../../apoio/agendador-pix.memoria';
import { catalogoCom } from '../../../../../apoio/catalogo-provedores-pix';
import { ProvedorPixFalso } from '../../../../../apoio/provedor-pix.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioLojasMemoria } from '../../../../../apoio/repositorio-lojas.memoria';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const AGORA = new Date('2026-11-21T22:05:00.000Z');
const CRIADO = new Date('2026-11-21T22:00:00.000Z');
const NOTIFICACAO = { provedor: 'mercado_pago', idExterno: '555' } as const;
const APROVADO = { situacao: 'aprovado', valor: 3500 } as const;

describe('confirmação do pagamento PIX (seção 11.17; RF10, seção 5.4, RNF10, RNF14)', () => {
  let lojas: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let pagamentos: RepositorioPagamentosMemoria;
  let pedidos: RepositorioPedidosMemoria;
  let notificador: NotificadorPedidosMemoria;
  let agendador: AgendadorPixMemoria;
  let mensagens: AgendadorMensagensMemoria;
  let cancelamentos: AgendadorCancelamentoMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let confirmar: ConfirmarPagamentoPix;
  let processar: ProcessarNotificacaoPagamentoPix;

  function conectar(tenantId = ANA, token = 'acesso-ana'): void {
    const cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    lojas.conectarPix(tenantId, {
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      tokenAcessoCifrado: cifrador.cifrar(token),
      tokenRenovacaoCifrado: cifrador.cifrar('renovacao'),
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
    });
  }

  /** Um pedido PIX aguardando pagamento e o pagamento dele, na loja. */
  async function semear(
    tenantId = ANA,
    pedidoId = 'pedido-1',
    idExterno = '555',
    status: 'aguardando_pagamento' | 'cancelado' = 'aguardando_pagamento',
  ): Promise<void> {
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        id: pedidoId,
        status,
        formaPagamento: 'pix',
        total: 3500,
        historicoStatus: [{ status: 'aguardando_pagamento', em: CRIADO }],
      }),
      tenantId,
    });
    const novo: PagamentoPixNovo = {
      pedidoId,
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno,
      copiaECola: 'copia-secreta',
      expiraEm: new Date('2026-11-21T22:15:00.000Z'),
      valor: 3500,
    };
    await pagamentos.inserir(tenantId, novo);
  }

  const situacaoDoPagamento = (tenantId = ANA, pedidoId = 'pedido-1') =>
    pagamentos.pagamentos.find(
      (p) => p.tenantId === tenantId && p.pedidoId === pedidoId,
    )?.situacao;
  const pedidoDe = (tenantId = ANA, id = 'pedido-1') =>
    pedidos.pedidos.find((p) => p.tenantId === tenantId && p.id === id)!;

  beforeEach(() => {
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [{ id: ANA } as never, { id: BETO } as never];
    provedor = new ProvedorPixFalso();
    provedor.aoConsultar = () => Promise.resolve(APROVADO);
    pagamentos = new RepositorioPagamentosMemoria();
    pedidos = new RepositorioPedidosMemoria();
    notificador = new NotificadorPedidosMemoria();
    agendador = new AgendadorPixMemoria();
    mensagens = new AgendadorMensagensMemoria();
    cancelamentos = new AgendadorCancelamentoMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    const relogio = new RelogioFixo(AGORA);
    const servico = new ServicoPagamentosPix(
      new ServicoCredenciaisPix(
        lojas,
        catalogoCom(provedor),
        new CifradorAesGcm(CONFIGURACAO_TESTE.criptografiaChaveCredenciais),
        relogio,
      ),
      catalogoCom(provedor),
      lojas,
      pagamentos,
      relogio,
    );
    confirmar = new ConfirmarPagamentoPix(
      unidade,
      pedidos,
      servico,
      notificador,
      relogio,
      mensagens,
      { obter: () => Promise.resolve({ prazoAceiteMinutos: 15 } as never) },
      cancelamentos,
    );
    processar = new ProcessarNotificacaoPagamentoPix(
      servico,
      pedidos,
      confirmar,
      agendador,
      relogio,
    );
    conectar();
  });

  describe('RF10: pagamento aprovado', () => {
    it('o pagamento vira aprovado e o pedido vira novo, com data e hora no histórico', async () => {
      await semear();

      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'confirmado',
      });

      expect(situacaoDoPagamento()).toBe('aprovado');
      expect(pedidoDe().status).toBe('novo');
      expect(pedidoDe().historicoStatus).toEqual([
        { status: 'aguardando_pagamento', em: CRIADO },
        { status: 'novo', em: AGORA },
      ]);
      expect(provedor.consultas).toEqual([
        { tokenAcesso: 'acesso-ana', idExterno: '555' },
      ]);
    });

    it('RF37, seção 5.7: o prazo de aceite conta da confirmação, não da criação do pedido', async () => {
      await semear();

      await processar.executar(NOTIFICACAO);

      expect(pedidoDe()).toMatchObject({
        prazoAceiteMinutos: 15,
        limiteAceiteEm: new Date(AGORA.getTime() + 15 * 60_000),
      });
    });

    it('RF37: a confirmação agenda um só cancelamento automático, para o limite, depois da transação', async () => {
      await semear();
      cancelamentos.aoAgendar = () => expect(unidade.emAndamento).toBe(false);

      await processar.executar(NOTIFICACAO);
      await processar.executar(NOTIFICACAO);

      expect(cancelamentos.cancelamentos).toEqual([
        {
          tenantId: ANA,
          pedidoId: pedidoDe().id,
          limiteAceiteEm: new Date(AGORA.getTime() + 15 * 60_000),
          numeroPedido: pedidoDe().numero,
        },
      ]);
    });

    it('RF07: a confirmação agenda uma só mensagem de novo, mesmo com a notificação repetida', async () => {
      await semear();

      await processar.executar(NOTIFICACAO);
      await processar.executar(NOTIFICACAO);

      expect(mensagens.mensagens).toEqual([
        {
          tenantId: ANA,
          pedidoId: pedidoDe().id,
          status: 'novo',
          numeroPedido: pedidoDe().numero,
        },
      ]);
    });

    it('a gravação é uma só transação e o aviso sai depois dela, com o pagamento aprovado', async () => {
      await semear();
      const durante: boolean[] = [];
      pagamentos.aoGravar = () => durante.push(unidade.emAndamento);
      pedidos.aoGravar = () => durante.push(unidade.emAndamento);
      notificador.aoAvisar = () => durante.push(unidade.emAndamento);

      await processar.executar(NOTIFICACAO);

      expect(durante).toEqual([true, true, false]);
      expect(notificador.confirmados).toHaveLength(1);
      expect(notificador.confirmados[0]).toMatchObject({
        id: 'pedido-1',
        status: 'novo',
      });
      expect(notificador.lojasAvisadas).toEqual([ANA]);
      expect(notificador.pagamentosAvisados).toEqual([
        expect.objectContaining({ situacao: 'aprovado' }),
      ]);
    });

    it('RNF10: a mesma notificação processada 3 vezes, em sequência, muda o pedido e avisa uma vez', async () => {
      await semear();

      const resultados = [
        await processar.executar(NOTIFICACAO),
        await processar.executar(NOTIFICACAO),
        await processar.executar(NOTIFICACAO),
      ];

      expect(resultados.map((r) => r.tipo)).toEqual([
        'confirmado',
        'sem_efeito',
        'sem_efeito',
      ]);
      expect(
        pedidoDe().historicoStatus.filter((h) => h.status === 'novo'),
      ).toHaveLength(1);
      expect(notificador.confirmados).toHaveLength(1);
    });

    it('RNF10: a mesma notificação processada 3 vezes ao mesmo tempo confirma uma vez', async () => {
      await semear();

      const resultados = await Promise.all([
        processar.executar(NOTIFICACAO),
        processar.executar(NOTIFICACAO),
        processar.executar(NOTIFICACAO),
      ]);

      expect(resultados.filter((r) => r.tipo === 'confirmado')).toHaveLength(1);
      expect(
        pedidoDe().historicoStatus.filter((h) => h.status === 'novo'),
      ).toHaveLength(1);
      expect(notificador.confirmados).toHaveLength(1);
    });

    it('o cliente cancelou no mesmo instante: a confirmação é desfeita sem erro e nada é avisado', async () => {
      await semear(ANA, 'pedido-1', '555', 'cancelado');

      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'sem_efeito',
      });

      expect(unidade.desfeitas).toBe(1);
      expect(pedidoDe().status).toBe('cancelado');
      expect(notificador.confirmados).toEqual([]);
    });
  });

  describe('o que o provedor diz', () => {
    it('aprovado com outro valor: não confirma e devolve o alerta com a loja e o número do pedido (RNF13)', async () => {
      await semear();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 3499 });

      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'valor_divergente',
        tenantId: ANA,
        numeroPedido: 12,
        valorCobrado: 3500,
        valorRecebido: 3499,
      });
      expect(situacaoDoPagamento()).toBe('pendente');
      expect(pedidoDe().status).toBe('aguardando_pagamento');
      expect(notificador.confirmados).toEqual([]);
    });

    it('ainda pendente no provedor: nada muda', async () => {
      await semear();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'pendente', valor: 3500 });

      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'sem_efeito',
      });
      expect(situacaoDoPagamento()).toBe('pendente');
    });

    it('RNF02: provedor fora lança, para o job ser repetido, e nada muda', async () => {
      await semear();
      provedor.aoConsultar = () => Promise.reject(new ProvedorIndisponivel());

      await expect(processar.executar(NOTIFICACAO)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      expect(situacaoDoPagamento()).toBe('pendente');
    });

    it.each([
      ['loja sem conexão', () => lojas.conectarPix(ANA, null)],
      [
        'credenciais recusadas pelo provedor',
        () => {
          provedor.aoConsultar = () =>
            Promise.reject(new CredenciaisRecusadas());
        },
      ],
    ])(
      'RNF13: %s: sem_credenciais com a loja e o número do pedido, sem lançar',
      async (_caso, preparar) => {
        await semear();
        preparar();

        expect(await processar.executar(NOTIFICACAO)).toEqual({
          tipo: 'sem_credenciais',
          tenantId: ANA,
          numeroPedido: 12,
        });
        expect(situacaoDoPagamento()).toBe('pendente');
      },
    );

    it('cobrança sem pedido: cobranca_sem_pedido, sem consultar o provedor', async () => {
      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'cobranca_sem_pedido',
      });
      await semear();
      pedidos.pedidos = [];

      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'cobranca_sem_pedido',
      });
      expect(provedor.consultas).toEqual([]);
    });
  });

  describe('seção 5.4: pagamento que chega depois do cancelamento', () => {
    it.each(['expirado', 'cancelado'] as const)(
      'pagamento %s com o provedor aprovado: estorno_pendente, estorno agendado e o pedido continua cancelado',
      async (situacao) => {
        await semear(ANA, 'pedido-1', '555', 'cancelado');
        pagamentos.pagamentos[0] = { ...pagamentos.pagamentos[0], situacao };

        expect(await processar.executar(NOTIFICACAO)).toEqual({
          tipo: 'estorno_agendado',
        });

        expect(situacaoDoPagamento()).toBe('estorno_pendente');
        expect(pedidoDe().status).toBe('cancelado');
        expect(agendador.estornos).toEqual([
          {
            tenantId: ANA,
            pagamentoId: pagamentos.pagamentos[0].id,
            numeroPedido: 12,
          },
        ]);
        expect(notificador.confirmados).toEqual([]);
      },
    );

    it('RNF10: outra execução já passou o pagamento a estorno_pendente: nada é agendado de novo', async () => {
      await semear(ANA, 'pedido-1', '555', 'cancelado');
      pagamentos.pagamentos[0] = {
        ...pagamentos.pagamentos[0],
        situacao: 'expirado',
      };
      pagamentos.aoGravar = () => {
        pagamentos.pagamentos[0] = {
          ...pagamentos.pagamentos[0],
          situacao: 'estorno_pendente',
        };
      };

      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'sem_efeito',
      });
      expect(agendador.estornos).toEqual([]);
    });

    it.each(['expirado', 'cancelado'] as const)(
      'E3-7 b: pagamento %s com o provedor aprovado em outro valor: estorno_pendente, estorno agendado, pedido cancelado e o alerta com os dois valores (RNF13)',
      async (situacao) => {
        await semear(ANA, 'pedido-1', '555', 'cancelado');
        pagamentos.pagamentos[0] = { ...pagamentos.pagamentos[0], situacao };
        provedor.aoConsultar = () =>
          Promise.resolve({ situacao: 'aprovado', valor: 1 });

        expect(await processar.executar(NOTIFICACAO)).toEqual({
          tipo: 'estorno_agendado',
          divergencia: {
            tenantId: ANA,
            numeroPedido: 12,
            valorCobrado: 3500,
            valorRecebido: 1,
          },
        });

        expect(situacaoDoPagamento()).toBe('estorno_pendente');
        expect(pagamentos.pagamentos[0].estornoSolicitadoEm).toEqual(AGORA);
        expect(pedidoDe().status).toBe('cancelado');
        expect(agendador.estornos).toHaveLength(1);
      },
    );

    it('E3-7 b: pendente com outro valor só dá log; depois que o cliente cancela, a reconsulta estorna', async () => {
      await semear();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 1 });
      expect((await processar.executar(NOTIFICACAO)).tipo).toBe(
        'valor_divergente',
      );
      expect(situacaoDoPagamento()).toBe('pendente');
      pagamentos.pagamentos[0] = {
        ...pagamentos.pagamentos[0],
        situacao: 'cancelado',
      };

      expect((await processar.executar(NOTIFICACAO)).tipo).toBe(
        'estorno_agendado',
      );
      expect(situacaoDoPagamento()).toBe('estorno_pendente');
    });

    it('E3-7 b: reconsulta sem pagamento no provedor (pendente): nada muda', async () => {
      await semear(ANA, 'pedido-1', '555', 'cancelado');
      pagamentos.pagamentos[0] = {
        ...pagamentos.pagamentos[0],
        situacao: 'cancelado',
      };
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'pendente', valor: 3500 });

      expect(await processar.executar(NOTIFICACAO)).toEqual({
        tipo: 'sem_efeito',
      });
      expect(situacaoDoPagamento()).toBe('cancelado');
      expect(agendador.estornos).toEqual([]);
    });

    it('RNF10: reconsulta e notificação atrasada processadas juntas geram um estorno_pendente e um agendarEstorno', async () => {
      await semear(ANA, 'pedido-1', '555', 'cancelado');
      pagamentos.pagamentos[0] = {
        ...pagamentos.pagamentos[0],
        situacao: 'expirado',
      };
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 1 });

      const resultados = await Promise.all([
        processar.executar(NOTIFICACAO),
        processar.executar(NOTIFICACAO),
      ]);

      expect(resultados.map((r) => r.tipo).sort()).toEqual([
        'estorno_agendado',
        'sem_efeito',
      ]);
      expect(agendador.estornos).toHaveLength(1);
    });
  });

  describe('RNF14: isolamento entre lojas', () => {
    it('a notificação de um pagamento da loja A nunca muda pedido da loja B', async () => {
      conectar(BETO, 'acesso-beto');
      await semear(ANA, 'pedido-ana', '555');
      await semear(BETO, 'pedido-beto', '777');

      await processar.executar(NOTIFICACAO);

      expect(situacaoDoPagamento(ANA, 'pedido-ana')).toBe('aprovado');
      expect(pedidoDe(ANA, 'pedido-ana').status).toBe('novo');
      expect(situacaoDoPagamento(BETO, 'pedido-beto')).toBe('pendente');
      expect(pedidoDe(BETO, 'pedido-beto').status).toBe('aguardando_pagamento');
      expect(provedor.consultas).toEqual([
        { tokenAcesso: 'acesso-ana', idExterno: '555' },
      ]);
      expect(notificador.lojasAvisadas).toEqual([ANA]);
    });

    it('a confirmação com a loja errada não muda o pagamento nem o pedido de outra', async () => {
      await semear(ANA, 'pedido-ana', '555');
      const pagamento = pagamentos.pagamentos[0];

      expect(
        await confirmar.executar(BETO, pagamento, pedidoDe(ANA, 'pedido-ana')),
      ).toBe(false);

      expect(situacaoDoPagamento(ANA, 'pedido-ana')).toBe('pendente');
      expect(pedidoDe(ANA, 'pedido-ana').status).toBe('aguardando_pagamento');
    });
  });

  it('um erro que não é de confirmação desfeita chega a quem chamou', async () => {
    await semear();
    pedidos.aoGravar = () => {
      throw new Error('banco fora');
    };

    await expect(processar.executar(NOTIFICACAO)).rejects.toThrow('banco fora');
    expect(notificador.confirmados).toEqual([]);
  });
});
