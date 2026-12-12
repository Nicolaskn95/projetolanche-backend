import { BullModule, getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';

import { ConfiguracaoModule } from '../../../../../../src/compartilhado/configuracao/configuracao.module';
import { FILA_ENVIO_WHATSAPP } from '../../../../../../src/compartilhado/filas/filas';
import { FilasModule } from '../../../../../../src/compartilhado/filas/filas.module';
import { RELOGIO } from '../../../../../../src/compartilhado/tempo/relogio.porta';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { StatusPedido } from '../../../../../../src/contratos';
import type { LojasParaPedido } from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-pedido.porta';
import { EnviarMensagemEntregadorCancelamento } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-entregador-cancelamento.caso-de-uso';
import { EnviarMensagemEntregador } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-entregador.caso-de-uso';
import { EnviarMensagemStatus } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-status.caso-de-uso';
import {
  MOTIVO_CANCELAMENTO_CLIENTE,
  MOTIVO_PIX_EXPIRADO,
} from '../../../../../../src/modulos/pedidos/dominio/mudanca-status';
import { ConsumidorEnvioWhatsapp } from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-envio-whatsapp';
import { AgendadorMensagensBullmq } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/agendador-mensagens.bullmq';
import { ServicoEnvioWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/servico-envio-whatsapp';
import { CADENCIA_ENVIO } from '../../../../../../src/modulos/whatsapp/aplicacao/portas/cadencia-envio.porta';
import { ProvedorWhatsappEvolution } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/provedor-whatsapp.evolution';
import { ConexaoWhatsappLojaMemoria } from '../../../../../apoio/conexao-whatsapp-loja.memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { subirMercadoPagoSimulado as subirEvolutionSimulada } from '../../../../../apoio/mercado-pago-simulado';
import { NumerosSemWhatsappMemoria } from '../../../../../apoio/numeros-sem-whatsapp.memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const ENVIO = '/message/sendText/loja-ana';
const LINK = '\nAcompanhe: https://app.teste/ana/pedidos/TOK';

const esperar = async (condicao: () => boolean) => {
  for (let i = 0; i < 100 && !condicao(); i += 1) {
    await new Promise((resolver) => setTimeout(resolver, 50));
  }
};

describe('mensagens de status pela fila envio-whatsapp contra a Evolution API simulada (RF07, RF30, RNF04)', () => {
  let modulo: TestingModule;
  let fila: Queue;
  let evolution: Awaited<ReturnType<typeof subirEvolutionSimulada>>;
  let pedidos: RepositorioPedidosMemoria;
  let conexoes: ConexaoWhatsappLojaMemoria;
  let agendador: AgendadorMensagensBullmq;
  let horarios: Date[];

  beforeAll(async () => {
    evolution = await subirEvolutionSimulada();
    pedidos = new RepositorioPedidosMemoria();
    conexoes = new ConexaoWhatsappLojaMemoria();
    const lojas = {
      obter: () => Promise.resolve({ nome: 'Lanche Ana', slug: 'ana' }),
    } as unknown as LojasParaPedido;
    const envio = new ServicoEnvioWhatsapp(
      conexoes,
      new ProvedorWhatsappEvolution({
        ...CONFIGURACAO_TESTE.evolution,
        url: evolution.url,
      }),
      new NumerosSemWhatsappMemoria(),
      () => 0,
    );
    modulo = await Test.createTestingModule({
      imports: [
        ConfiguracaoModule,
        FilasModule,
        BullModule.registerQueue({ name: FILA_ENVIO_WHATSAPP }),
      ],
      providers: [
        {
          provide: EnviarMensagemStatus,
          useValue: new EnviarMensagemStatus(
            pedidos,
            lojas,
            envio,
            'https://app.teste',
          ),
        },
        {
          provide: EnviarMensagemEntregador,
          useValue: new EnviarMensagemEntregador(pedidos, lojas, envio),
        },
        {
          provide: EnviarMensagemEntregadorCancelamento,
          useValue: new EnviarMensagemEntregadorCancelamento(
            pedidos,
            lojas,
            envio,
          ),
        },
        {
          provide: CADENCIA_ENVIO,
          useValue: {
            reservar: () => Promise.resolve(horarios.shift() ?? new Date(0)),
          },
        },
        { provide: RELOGIO, useValue: { agora: () => new Date() } },
        ConsumidorEnvioWhatsapp,
        AgendadorMensagensBullmq,
      ],
    }).compile();
    fila = modulo.get(getQueueToken(FILA_ENVIO_WHATSAPP));
    await fila.obliterate({ force: true });
    await modulo.init();
    agendador = modulo.get(AgendadorMensagensBullmq);
  });

  afterAll(async () => {
    await fila.obliterate({ force: true });
    await modulo.close();
    await evolution.fechar();
  });

  beforeEach(async () => {
    evolution.limpar();
    evolution.responder('POST', ENVIO, { status: 201, corpo: {} });
    conexoes.registrar(ANA, { situacao: 'conectado', instancia: 'loja-ana' });
    pedidos.pedidos = [];
    horarios = [];
    await fila.obliterate({ force: true });
  });

  function gravar(
    id: string,
    campos: Parameters<typeof pedidoDeTeste>[0] = {},
    tenantId = ANA,
  ) {
    pedidos.pedidos.push({
      ...pedidoDeTeste({ id, tokenAcompanhamento: 'TOK', ...campos }),
      tenantId,
    });
  }

  async function enviar(id: string, status: StatusPedido) {
    await agendador.agendarMensagemStatus(ANA, id, status, 12);
  }

  it.each([
    ['novo', {}, 'Lanche Ana: recebemos seu pedido #12.'],
    [
      'confirmado',
      { previsaoEm: new Date('2026-11-20T23:45:00.000Z') },
      'Lanche Ana: pedido #12 confirmado. Previsão: 20:45.',
    ],
    ['confirmado', {}, 'Lanche Ana: pedido #12 confirmado.'],
    ['em_preparo', {}, 'Lanche Ana: seu pedido #12 está em preparo.'],
    ['saiu_para_entrega', {}, 'Lanche Ana: seu pedido #12 saiu para entrega.'],
    [
      'pronto_para_retirada',
      {},
      'Lanche Ana: seu pedido #12 está pronto para retirada.',
    ],
    [
      'recusado',
      { motivoCancelamento: 'Acabou o pão.' },
      'Lanche Ana: pedido #12 recusado.\nMotivo: Acabou o pão.',
    ],
    [
      'cancelado',
      { motivoCancelamento: MOTIVO_CANCELAMENTO_CLIENTE },
      `Lanche Ana: pedido #12 cancelado.\nMotivo: ${MOTIVO_CANCELAMENTO_CLIENTE}`,
    ],
    [
      'cancelado',
      { motivoCancelamento: 'Sem gás.' },
      'Lanche Ana: pedido #12 cancelado.\nMotivo: Sem gás.',
    ],
    [
      'cancelado',
      { motivoCancelamento: MOTIVO_PIX_EXPIRADO },
      `Lanche Ana: pedido #12 cancelado.\nMotivo: ${MOTIVO_PIX_EXPIRADO}`,
    ],
  ] as const)(
    'RF07: %s envia ao 55 + WhatsApp do cliente o texto exato com o link',
    async (status, campos, frase) => {
      gravar(`p-${status}`, campos);

      await enviar(`p-${status}`, status);
      await esperar(() => evolution.recebidas.length > 0);

      expect(evolution.recebidas).toHaveLength(1);
      expect(evolution.recebidas[0].corpo).toEqual({
        delay: 0,
        number: '5513999990000',
        text: frase + LINK,
      });
    },
  );

  it('seção 11.24: o mesmo pedido e status agendado de novo não gera segundo envio (jobId)', async () => {
    gravar('p-dup');

    await enviar('p-dup', 'novo');
    await enviar('p-dup', 'novo');
    await esperar(() => evolution.recebidas.length > 0);
    await new Promise((resolver) => setTimeout(resolver, 300));

    expect(evolution.recebidas).toHaveLength(1);
  });

  it('RNF04: antes do horário da loja o job espera na fila, sem gastar tentativa, e depois envia', async () => {
    const horario = new Date(Date.now() + 1500);
    horarios = [horario];
    gravar('p-espera');

    await enviar('p-espera', 'novo');
    await new Promise((resolver) => setTimeout(resolver, 500));

    expect(evolution.recebidas).toEqual([]);
    const job = await fila.getJob('status-p-espera-novo');
    expect(await job?.getState()).toBe('delayed');
    expect(job?.attemptsMade).toBe(0);

    await esperar(() => evolution.recebidas.length > 0);
    await new Promise((resolver) => setTimeout(resolver, 300));
    expect(Date.now()).toBeGreaterThanOrEqual(horario.getTime());
    expect(evolution.recebidas).toHaveLength(1);
    expect(await job?.getState()).toBe('completed');
  });

  it('RNF04: a espera de um job não segura os que já podem sair', async () => {
    horarios = [new Date(Date.now() + 60_000)];
    gravar('p-lento');
    gravar('p-livre');

    await enviar('p-lento', 'novo');
    await new Promise((resolver) => setTimeout(resolver, 200));
    await enviar('p-livre', 'em_preparo');
    await esperar(() => evolution.recebidas.length > 0);

    expect(evolution.recebidas).toHaveLength(1);
    expect(evolution.recebidas[0].corpo).toMatchObject({
      text: `Lanche Ana: seu pedido #12 está em preparo.${LINK}`,
    });
  });

  it('RNF04: sem confirmação do envio (504) o job termina, para não duplicar a mensagem', async () => {
    evolution.responder('POST', ENVIO, { status: 504 });
    gravar('p-504');

    await enviar('p-504', 'novo');
    await esperar(() => evolution.recebidas.length > 0);
    await new Promise((resolver) => setTimeout(resolver, 300));

    expect(evolution.recebidas).toHaveLength(1);
    const job = await fila.getJob('status-p-504-novo');
    expect(await job?.getState()).toBe('completed');
  });

  it('RF30: loja fora de conectado não chama a Evolution API e o job termina sem nova tentativa', async () => {
    conexoes.registrar(ANA, { situacao: 'desconectado' });
    gravar('p-fora');

    await enviar('p-fora', 'novo');
    await new Promise((resolver) => setTimeout(resolver, 500));

    expect(evolution.recebidas).toEqual([]);
    const job = await fila.getJob('status-p-fora-novo');
    expect(await job?.getState()).toBe('completed');
  });

  it('RNF14: job com o tenantId de uma loja e o pedido de outra não envia nada', async () => {
    gravar('p-beto', {}, BETO);

    await enviar('p-beto', 'novo');
    await new Promise((resolver) => setTimeout(resolver, 500));

    expect(evolution.recebidas).toEqual([]);
  });

  it('RNF04: Evolution API fora do ar não lança no agendamento e o job fica para nova tentativa', async () => {
    evolution.responder('POST', ENVIO, { status: 500 });
    gravar('p-erro');

    await expect(enviar('p-erro', 'novo')).resolves.toBeUndefined();
    await esperar(() => evolution.recebidas.length > 0);
    await new Promise((resolver) => setTimeout(resolver, 300));

    expect(evolution.recebidas).toHaveLength(1);
    const job = await fila.getJob('status-p-erro-novo');
    expect(await job?.getState()).toBe('delayed');
  });

  describe('mensagem ao entregador (RF28, seção 11.25)', () => {
    const ENDERECO = {
      cep: '01234567',
      logradouro: 'Rua das Flores',
      numero: '123',
      complemento: 'Apto 4',
      pontoReferencia: 'perto da padaria',
      bairro: 'Centro',
      cidade: 'São Paulo',
      uf: 'SP',
    } as const;
    const ENTREGADOR = {
      entregadorId: 'e-1',
      nome: 'Zé Moto',
      whatsapp: '11955554444',
    };
    const CABECALHO =
      'Lanche Ana: entrega do pedido #12\nCliente: Carla, (13) 99999-0000\n';
    const ENDERECO_COMPLETO =
      'Endereço: Rua das Flores, 123, Apto 4 - Centro, São Paulo/SP - CEP 01234-567\nReferência: perto da padaria\n';
    const ENDERECO_MINIMO =
      'Endereço: Rua das Flores, 123 - Centro, São Paulo - CEP 01234-567\n';

    const despachado = (campos: Parameters<typeof pedidoDeTeste>[0]) => ({
      tipo: 'delivery' as const,
      status: 'saiu_para_entrega' as const,
      total: 4500,
      endereco: ENDERECO,
      entregador: ENTREGADOR,
      ...campos,
    });

    it.each([
      [
        'dinheiro com troco, endereço completo',
        { formaPagamento: 'dinheiro', trocoPara: 5000 },
        ENDERECO_COMPLETO,
        'Cobrar: R$ 45,00 em dinheiro. Levar troco de R$ 5,00 (troco para R$ 50,00).',
      ],
      [
        'dinheiro sem troco, sem complemento, referência nem UF',
        {
          formaPagamento: 'dinheiro',
          trocoPara: null,
          endereco: {
            ...ENDERECO,
            complemento: null,
            pontoReferencia: null,
            uf: null,
          },
        },
        ENDERECO_MINIMO,
        'Cobrar: R$ 45,00 em dinheiro, sem troco.',
      ],
      [
        'cartão na entrega',
        { formaPagamento: 'cartao_entrega', trocoPara: null },
        ENDERECO_COMPLETO,
        'Cobrar: R$ 45,00 no cartão.',
      ],
      [
        'PIX pago',
        { formaPagamento: 'pix', trocoPara: null },
        ENDERECO_COMPLETO,
        'Pago por PIX. Não cobrar.',
      ],
    ] as const)(
      'RF28: %s envia ao 55 + WhatsApp do entregador o texto exato',
      async (_nome, campos, endereco, cobranca) => {
        gravar('p-ent', despachado(campos));

        await agendador.agendarMensagemEntregador(ANA, 'p-ent', 12);
        await esperar(() => evolution.recebidas.length > 0);

        expect(evolution.recebidas).toHaveLength(1);
        expect(evolution.recebidas[0].corpo).toEqual({
          delay: 0,
          number: '5511955554444',
          text: CABECALHO + endereco + cobranca,
        });
      },
    );

    it.each([
      [
        'modo raio com ponto',
        { pontoEntrega: { latitude: -23.55052, longitude: -46.633308 } },
        'Mapa: https://www.google.com/maps/search/?api=1&query=-23.550520,-46.633308\n',
      ],
      ['modo raio com ponto excluído', { pontoEntrega: null }, ''],
    ] as const)(
      'p24: %s: o texto exato ao entregador',
      async (_nome, ponto, mapa) => {
        gravar(
          'p-raio',
          despachado({
            formaPagamento: 'pix',
            trocoPara: null,
            calculoEntrega: {
              modo: 'raio',
              bairro: null,
              cidade: null,
              distanciaMetros: 2500,
              faixaTetoMetros: 3000,
              origemMedicao: 'rota',
              ...ponto,
            },
          }),
        );

        await agendador.agendarMensagemEntregador(ANA, 'p-raio', 12);
        await esperar(() => evolution.recebidas.length > 0);

        expect(evolution.recebidas[0].corpo).toEqual({
          delay: 0,
          number: '5511955554444',
          text:
            CABECALHO + ENDERECO_COMPLETO + mapa + 'Pago por PIX. Não cobrar.',
        });
      },
    );

    it('seção 11.26: o mesmo pedido agendado de novo não gera segundo envio (jobId entregador-<pedidoId>)', async () => {
      gravar('p-ent', despachado({ formaPagamento: 'pix', trocoPara: null }));

      await agendador.agendarMensagemEntregador(ANA, 'p-ent', 12);
      await agendador.agendarMensagemEntregador(ANA, 'p-ent', 12);
      await esperar(() => evolution.recebidas.length > 0);
      await new Promise((resolver) => setTimeout(resolver, 300));

      expect(evolution.recebidas).toHaveLength(1);
    });

    it('RNF14: job da loja Ana com pedido da loja Beto não envia nada', async () => {
      gravar('p-beto', despachado({}), BETO);

      await agendador.agendarMensagemEntregador(ANA, 'p-beto', 12);
      await new Promise((resolver) => setTimeout(resolver, 500));

      expect(evolution.recebidas).toEqual([]);
    });

    it('RNF04: Evolution API fora do ar deixa o job do entregador para nova tentativa', async () => {
      evolution.responder('POST', ENVIO, { status: 500 });
      gravar('p-ent', despachado({}));

      await agendador.agendarMensagemEntregador(ANA, 'p-ent', 12);
      await esperar(() => evolution.recebidas.length > 0);
      await new Promise((resolver) => setTimeout(resolver, 300));

      const job = await fila.getJob('entregador-p-ent');
      expect(await job?.getState()).toBe('delayed');
    });
  });

  describe('aviso de cancelamento ao entregador (RF28 ampliado)', () => {
    const CANCELADO = {
      tipo: 'delivery' as const,
      status: 'cancelado' as const,
      motivoCancelamento: 'Cliente desistiu.',
      entregador: {
        entregadorId: 'e-1',
        nome: 'Zé Moto',
        whatsapp: '11955554444',
      },
    };

    it('envia ao 55 + WhatsApp do entregador o texto com o motivo, uma vez só mesmo repetindo o agendamento (jobId)', async () => {
      gravar('p-can', CANCELADO);

      await agendador.agendarMensagemEntregadorCancelamento(ANA, 'p-can', 12);
      await agendador.agendarMensagemEntregadorCancelamento(ANA, 'p-can', 12);
      await esperar(() => evolution.recebidas.length > 0);
      await new Promise((resolver) => setTimeout(resolver, 300));

      expect(evolution.recebidas).toHaveLength(1);
      expect(evolution.recebidas[0].corpo).toEqual({
        delay: 0,
        number: '5511955554444',
        text: 'Lanche Ana: a entrega do pedido #12 foi cancelada.\nMotivo: Cliente desistiu.',
      });
    });

    it('RNF14: job da loja Ana com pedido da loja Beto não envia nada', async () => {
      gravar('p-beto', CANCELADO, BETO);

      await agendador.agendarMensagemEntregadorCancelamento(ANA, 'p-beto', 12);
      await new Promise((resolver) => setTimeout(resolver, 500));

      expect(evolution.recebidas).toEqual([]);
    });
  });
});
