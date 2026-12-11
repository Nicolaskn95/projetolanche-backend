import { AgendadorCancelamentoMemoria } from '../../../../../apoio/agendador-cancelamento.memoria';
import { CifradorAesGcm } from '../../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { ServicoCredenciaisPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-pagamentos-pix';
import { ConfirmarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/confirmar-pagamento-pix.caso-de-uso';
import { ProcessarNotificacaoPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/processar-notificacao-pagamento-pix.caso-de-uso';
import { ExpirarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/expirar-pagamento-pix.caso-de-uso';
import { VarrerPagamentosPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/varrer-pagamentos-pix.caso-de-uso';
import { CuponsEmMemoria } from '../../../../../apoio/cupons-em-memoria';
import { AgendadorMensagensMemoria } from '../../../../../apoio/agendador-mensagens.memoria';
import { AgendadorPixMemoria } from '../../../../../apoio/agendador-pix.memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import {
  NotificadorPedidosMemoria,
  RepositorioPedidosMemoria,
} from '../../../../../apoio/pedidos-em-memoria';
import { catalogoCom } from '../../../../../apoio/catalogo-provedores-pix';
import { ProvedorPixFalso } from '../../../../../apoio/provedor-pix.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioLojasMemoria } from '../../../../../apoio/repositorio-lojas.memoria';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const CRIADO = new Date('2026-11-21T22:00:00.000Z');
const VALIDADE = new Date('2026-11-21T22:15:00.000Z');
const AGORA = new Date('2026-11-21T22:15:00.000Z');
const MOTIVO = 'O pagamento PIX não foi confirmado em 30 minutos.';
const PENDENTE = { situacao: 'pendente', valor: 3500 } as const;

describe('expiração do PIX e varredura (seção 11.18; seção 5.4, RNF14)', () => {
  let lojas: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let pagamentos: RepositorioPagamentosMemoria;
  let pedidos: RepositorioPedidosMemoria;
  let notificador: NotificadorPedidosMemoria;
  let agendador: AgendadorPixMemoria;
  let mensagens: AgendadorMensagensMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let expirar: ExpirarPagamentoPix;
  let varrer: VarrerPagamentosPix;
  let relogio: RelogioFixo;
  let servico: ServicoPagamentosPix;
  let confirmar: ConfirmarPagamentoPix;

  function conectar(tenantId = ANA): void {
    const cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    lojas.conectarPix(tenantId, {
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      tokenAcessoCifrado: cifrador.cifrar('acesso'),
      tokenRenovacaoCifrado: cifrador.cifrar('renovacao'),
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
    });
  }

  async function semear(
    tenantId = ANA,
    pedidoId = 'pedido-1',
  ): Promise<string> {
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        id: pedidoId,
        status: 'aguardando_pagamento',
        formaPagamento: 'pix',
        total: 3500,
        historicoStatus: [{ status: 'aguardando_pagamento', em: CRIADO }],
      }),
      tenantId,
    });
    await pagamentos.inserir(tenantId, {
      pedidoId,
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: `ext-${pedidoId}`,
      copiaECola: 'copia-secreta',
      expiraEm: VALIDADE,
      valor: 3500,
    });
    return pagamentoDe(tenantId, pedidoId).id;
  }

  const pagamentoDe = (tenantId = ANA, pedidoId = 'pedido-1') =>
    pagamentos.pagamentos.find(
      (p) => p.tenantId === tenantId && p.pedidoId === pedidoId,
    )!;
  const pedidoDe = (tenantId = ANA, id = 'pedido-1') =>
    pedidos.pedidos.find((p) => p.tenantId === tenantId && p.id === id)!;

  let cupons: CuponsEmMemoria;
  beforeEach(() => {
    cupons = new CuponsEmMemoria();
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [{ id: ANA } as never, { id: BETO } as never];
    provedor = new ProvedorPixFalso();
    provedor.aoConsultar = () => Promise.resolve(PENDENTE);
    pagamentos = new RepositorioPagamentosMemoria();
    pedidos = new RepositorioPedidosMemoria();
    notificador = new NotificadorPedidosMemoria();
    agendador = new AgendadorPixMemoria();
    mensagens = new AgendadorMensagensMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    relogio = new RelogioFixo(AGORA);
    servico = new ServicoPagamentosPix(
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
      new AgendadorCancelamentoMemoria(),
    );
    expirar = new ExpirarPagamentoPix(
      unidade,
      servico,
      pedidos,
      confirmar,
      notificador,
      agendador,
      relogio,
      mensagens,
      cupons.servico,
    );
    varrer = new VarrerPagamentosPix(servico, pedidos, agendador, relogio);
    conectar();
  });

  describe('job expirar-pagamento', () => {
    it('RF07: a expiração agenda a mensagem de cancelado, e o job repetido não agenda outra', async () => {
      const id = await semear();

      await expirar.executar(ANA, id);
      await expirar.executar(ANA, id);

      expect(mensagens.mensagens).toEqual([
        {
          tenantId: ANA,
          pedidoId: 'pedido-1',
          status: 'cancelado',
          numeroPedido: 12,
        },
      ]);
    });

    it('seção 5.4: pendente no provedor: pagamento expirado, pedido cancelado com o motivo e o histórico, e aviso com o pagamento expirado', async () => {
      const id = await semear();

      expect(await expirar.executar(ANA, id)).toEqual({
        tipo: 'expirado',
        semConsulta: false,
        tenantId: ANA,
        numeroPedido: 12,
      });

      expect(pagamentoDe().situacao).toBe('expirado');
      expect(pedidoDe()).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: MOTIVO,
        origemCancelamento: 'pix_expirado',
        canceladoEm: AGORA,
        historicoStatus: [
          { status: 'aguardando_pagamento', em: CRIADO },
          { status: 'cancelado', em: AGORA },
        ],
      });
      expect(notificador.atualizados).toEqual([
        expect.objectContaining({ id: 'pedido-1', status: 'cancelado' }),
      ]);
      expect(notificador.pagamentosAvisados).toEqual([
        expect.objectContaining({ situacao: 'expirado' }),
      ]);
      expect(notificador.lojasAvisadas).toEqual([ANA]);
      expect(notificador.confirmados).toEqual([]);
      expect(provedor.consultas).toEqual([
        { tokenAcesso: 'acesso', idExterno: 'ext-pedido-1' },
      ]);
    });

    it('seção 5.5: a expiração devolve o uso do cupom do pedido na mesma transação; o job repetido não devolve de novo', async () => {
      const id = await semear();
      const cupom = await cupons.reservado(ANA, pedidoDe());
      await cupons.cupons.somarUso(ANA, cupom.cupomId); // outro pedido com o mesmo cupom
      pedidos.pedidos = pedidos.pedidos.map((p) => ({ ...p, cupom }));
      const durante: boolean[] = [];
      const devolver = cupons.servico.devolver.bind(cupons.servico);
      cupons.servico.devolver = (...args) => {
        durante.push(unidade.emAndamento);
        return devolver(...args);
      };

      await expirar.executar(ANA, id);
      await expirar.executar(ANA, id);

      expect(durante).toEqual([true]);
      expect(await cupons.usosRealizados(ANA, cupom.cupomId)).toBe(1);
      expect(cupons.usos.usos).toEqual([]);
    });

    it('a gravação é uma só transação e o aviso sai depois dela', async () => {
      const id = await semear();
      const durante: boolean[] = [];
      pagamentos.aoGravar = () => durante.push(unidade.emAndamento);
      pedidos.aoGravar = () => durante.push(unidade.emAndamento);
      notificador.aoAvisar = () => durante.push(unidade.emAndamento);

      await expirar.executar(ANA, id);

      expect(durante).toEqual([true, true, false]);
    });

    it('pago no último minuto: o pedido vai para novo pelo caso de uso da confirmação, com pedido:recebido, e não é cancelado', async () => {
      const id = await semear();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 3500 });

      expect(await expirar.executar(ANA, id)).toEqual({ tipo: 'confirmado' });

      expect(pagamentoDe().situacao).toBe('aprovado');
      expect(pedidoDe().status).toBe('novo');
      expect(notificador.confirmados).toHaveLength(1);
      expect(notificador.atualizados).toEqual([]);
    });

    it('a confirmação não valeu (outra execução venceu): sem efeito, sem aviso', async () => {
      const id = await semear();
      provedor.aoConsultar = () => {
        pedidos.pedidos[0] = { ...pedidoDe(), status: 'cancelado' };
        return Promise.resolve({ situacao: 'aprovado', valor: 3500 });
      };

      expect(await expirar.executar(ANA, id)).toEqual({ tipo: 'sem_efeito' });
      expect(notificador.confirmados).toEqual([]);
    });

    it('E3-7 b: aprovado com outro valor: não confirma, o pedido é cancelado com o motivo de sempre e a reconsulta é agendada depois da transação', async () => {
      const id = await semear();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 1 });
      const durante: boolean[] = [];
      agendador.aoAgendar = () => durante.push(unidade.emAndamento);

      expect(await expirar.executar(ANA, id)).toMatchObject({
        tipo: 'expirado',
        semConsulta: false,
        valorDivergente: { valorCobrado: 3500, valorRecebido: 1 },
      });

      expect(pedidoDe()).toMatchObject({
        status: 'cancelado',
        motivoCancelamento: MOTIVO,
      });
      expect(agendador.reconsultas).toEqual([
        {
          tenantId: ANA,
          provedor: 'mercado_pago',
          idExterno: 'ext-pedido-1',
          pagamentoId: id,
          numeroPedido: 12,
        },
      ]);
      expect(durante).toEqual([false]);
    });

    it('E3-7 b: a reconsulta processada deixa o pagamento estorno_pendente com o estorno agendado, e o pedido segue cancelado', async () => {
      const id = await semear();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 1 });
      await expirar.executar(ANA, id);
      const processar = new ProcessarNotificacaoPagamentoPix(
        servico,
        pedidos,
        confirmar,
        agendador,
        relogio,
      );

      const { provedor: p, idExterno } = agendador.reconsultas[0];
      await processar.executar({ provedor: p, idExterno });

      expect(pagamentoDe().situacao).toBe('estorno_pendente');
      expect(pedidoDe().status).toBe('cancelado');
      expect(agendador.estornos).toEqual([
        { tenantId: ANA, pagamentoId: id, numeroPedido: 12 },
      ]);
    });

    it('provedor fora na expiração: a reconsulta é agendada; credenciais recusadas, loja sem conexão ou provedor pendente: não', async () => {
      const id = await semear();
      provedor.aoConsultar = () => Promise.reject(new ProvedorIndisponivel());
      await expirar.executar(ANA, id);
      expect(agendador.reconsultas).toHaveLength(1);

      const outro = await semear(ANA, 'pedido-2');
      provedor.aoConsultar = () => Promise.reject(new CredenciaisRecusadas());
      await expirar.executar(ANA, outro);
      const terceiro = await semear(ANA, 'pedido-3');
      provedor.aoConsultar = () => Promise.resolve(PENDENTE);
      await expirar.executar(ANA, terceiro);
      const quarto = await semear(ANA, 'pedido-4');
      lojas.conectarPix(ANA, null);
      await expirar.executar(ANA, quarto);

      expect(agendador.reconsultas).toHaveLength(1);
    });

    it('pago no último minuto (mesmo valor): confirma e não agenda reconsulta', async () => {
      const id = await semear();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 3500 });

      await expirar.executar(ANA, id);

      expect(agendador.reconsultas).toEqual([]);
    });

    it.each([
      [
        'provedor fora',
        () => {
          provedor.aoConsultar = () =>
            Promise.reject(new ProvedorIndisponivel());
        },
      ],
      [
        'credenciais recusadas',
        () => {
          provedor.aoConsultar = () =>
            Promise.reject(new CredenciaisRecusadas());
        },
      ],
      ['loja sem conexão', () => lojas.conectarPix(ANA, null)],
    ])(
      'seção 12.1: %s: o pedido é cancelado mesmo assim, avisando que não conferiu',
      async (_caso, preparar) => {
        const id = await semear();
        preparar();

        expect(await expirar.executar(ANA, id)).toMatchObject({
          tipo: 'expirado',
          semConsulta: true,
        });

        expect(pagamentoDe().situacao).toBe('expirado');
        expect(pedidoDe().status).toBe('cancelado');
      },
    );

    it('um erro que não é do provedor chega a quem chamou, para o job ser repetido', async () => {
      const id = await semear();
      provedor.aoConsultar = () => Promise.reject(new Error('rede'));

      await expect(expirar.executar(ANA, id)).rejects.toThrow('rede');
      expect(pagamentoDe().situacao).toBe('pendente');
    });

    it.each(['aprovado', 'cancelado', 'expirado', 'estorno_pendente'] as const)(
      'job repetido ou atrasado com o pagamento já %s: não faz nada',
      async (situacao) => {
        const id = await semear();
        pagamentos.pagamentos[0] = { ...pagamentos.pagamentos[0], situacao };

        expect(await expirar.executar(ANA, id)).toEqual({ tipo: 'sem_efeito' });

        expect(provedor.consultas).toEqual([]);
        expect(pedidoDe().status).toBe('aguardando_pagamento');
        expect(notificador.atualizados).toEqual([]);
      },
    );

    it('o mesmo job 3 vezes ao mesmo tempo cancela e avisa uma vez', async () => {
      const id = await semear();

      const resultados = await Promise.all([
        expirar.executar(ANA, id),
        expirar.executar(ANA, id),
        expirar.executar(ANA, id),
      ]);

      expect(resultados.filter((r) => r.tipo === 'expirado')).toHaveLength(1);
      expect(
        pedidoDe().historicoStatus.filter((h) => h.status === 'cancelado'),
      ).toHaveLength(1);
      expect(notificador.atualizados).toHaveLength(1);
    });

    it('o cliente cancelou entre a leitura e a gravação do pedido: desfeito, sem aviso', async () => {
      const id = await semear();
      pedidos.aoGravar = () => {
        pedidos.pedidos[0] = { ...pedidoDe(), status: 'cancelado' };
      };

      expect(await expirar.executar(ANA, id)).toEqual({ tipo: 'sem_efeito' });
      expect(unidade.desfeitas).toBe(1);
      expect(notificador.atualizados).toEqual([]);
    });

    it('pagamento sem pedido: sem efeito', async () => {
      const id = await semear();
      pedidos.pedidos = [];

      expect(await expirar.executar(ANA, id)).toEqual({ tipo: 'sem_efeito' });
      expect(provedor.consultas).toEqual([]);
    });

    it('um erro da gravação que não é de expiração recusada chega a quem chamou', async () => {
      const id = await semear();
      pedidos.aoGravar = () => {
        throw new Error('banco fora');
      };

      await expect(expirar.executar(ANA, id)).rejects.toThrow('banco fora');
      expect(notificador.atualizados).toEqual([]);
    });

    it('RNF14: o job de uma loja nunca muda pedido nem pagamento de outra', async () => {
      conectar(BETO);
      const idAna = await semear(ANA, 'pedido-ana');
      await semear(BETO, 'pedido-beto');

      expect(await expirar.executar(BETO, idAna)).toEqual({
        tipo: 'sem_efeito',
      });
      await expirar.executar(ANA, idAna);

      expect(pagamentoDe(ANA, 'pedido-ana').situacao).toBe('expirado');
      expect(pedidoDe(ANA, 'pedido-ana').status).toBe('cancelado');
      expect(pagamentoDe(BETO, 'pedido-beto').situacao).toBe('pendente');
      expect(pedidoDe(BETO, 'pedido-beto').status).toBe('aguardando_pagamento');
      expect(notificador.lojasAvisadas).toEqual([ANA]);
    });
  });

  describe('varredura (proteção da seção 5.4)', () => {
    it('o pendente vencido há mais de 1 minuto ganha o job de expiração, com a validade e o número do pedido', async () => {
      const id = await semear();
      relogio.avancar(61_000);

      expect(await varrer.executar()).toEqual({ expiracoes: 1, estornos: 0 });

      expect(agendador.expiracoes).toEqual([
        {
          tenantId: ANA,
          pagamentoId: id,
          expiraEm: VALIDADE,
          numeroPedido: 12,
        },
      ]);
    });

    it('o pendente que venceu agora há pouco fica para o job agendado', async () => {
      await semear();
      relogio.avancar(30_000);

      expect(await varrer.executar()).toEqual({ expiracoes: 0, estornos: 0 });
      expect(agendador.expiracoes).toEqual([]);
    });

    it('o estorno_pendente ganha o job de estorno, da loja dele (RNF14)', async () => {
      conectar(BETO);
      await semear(ANA, 'pedido-ana');
      const id = await semear(BETO, 'pedido-beto');
      pagamentos.pagamentos[1] = {
        ...pagamentos.pagamentos[1],
        situacao: 'estorno_pendente',
      };

      expect(await varrer.executar()).toEqual({ expiracoes: 0, estornos: 1 });

      expect(agendador.estornos).toEqual([
        { tenantId: BETO, pagamentoId: id, numeroPedido: 12 },
      ]);
    });

    it('pagamento sem pedido é ignorado', async () => {
      await semear();
      pedidos.pedidos = [];
      relogio.avancar(300_000);

      expect(await varrer.executar()).toEqual({ expiracoes: 0, estornos: 0 });
    });

    it('o resto (aprovado, expirado) não ganha job', async () => {
      await semear();
      pagamentos.pagamentos[0] = {
        ...pagamentos.pagamentos[0],
        situacao: 'aprovado',
      };
      relogio.avancar(300_000);

      expect(await varrer.executar()).toEqual({ expiracoes: 0, estornos: 0 });
    });
  });
});
