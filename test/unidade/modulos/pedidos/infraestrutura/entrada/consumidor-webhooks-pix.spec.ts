import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { NotificacaoDePagamento } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/pagamentos-pix.porta';
import type {
  ProcessarNotificacaoPagamentoPix,
  ResultadoNotificacao,
} from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/processar-notificacao-pagamento-pix.caso-de-uso';
import { ConsumidorWebhooksPix } from '../../../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-webhooks-pix';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const NOTIFICACAO: NotificacaoDePagamento = {
  provedor: 'mercado_pago',
  idExterno: '555',
};

describe('ConsumidorWebhooksPix (fila webhooks-pix, seção 11.20)', () => {
  let registro: RegistroFalso;
  let recebidas: NotificacaoDePagamento[];
  let resultado: () => Promise<ResultadoNotificacao>;
  let consumidor: ConsumidorWebhooksPix;

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    recebidas = [];
    resultado = () => Promise.resolve({ tipo: 'confirmado' });
    consumidor = new ConsumidorWebhooksPix({
      executar: (notificacao: NotificacaoDePagamento) => {
        recebidas.push(notificacao);
        return resultado();
      },
    } as unknown as ProcessarNotificacaoPagamentoPix);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  const processar = () =>
    consumidor.process({ data: NOTIFICACAO } as Job<NotificacaoDePagamento>);

  it.each([
    { tipo: 'confirmado' },
    { tipo: 'estorno_agendado' },
    { tipo: 'sem_efeito' },
  ] as const)('processa o job e não registra nada em %j', async (retorno) => {
    resultado = () => Promise.resolve(retorno);

    await processar();

    expect(recebidas).toEqual([NOTIFICACAO]);
    expect(registro.avisos).toEqual([]);
    expect(registro.erros).toEqual([]);
  });

  it('cobrança sem pedido: log de aviso e o job termina sem erro', async () => {
    resultado = () => Promise.resolve({ tipo: 'cobranca_sem_pedido' });

    await expect(processar()).resolves.toBeUndefined();

    expect(registro.avisos).toEqual([
      expect.stringContaining(
        'Notificação de pagamento sem pedido: mercado_pago 555.',
      ),
    ]);
    expect(registro.erros).toEqual([]);
  });

  it('RNF13: sem credenciais: log de erro com a loja e o número do pedido, sem lançar', async () => {
    resultado = () =>
      Promise.resolve({
        tipo: 'sem_credenciais',
        tenantId: ANA,
        numeroPedido: 12,
      });

    await expect(processar()).resolves.toBeUndefined();

    expect(registro.erros).toEqual([
      expect.stringContaining(
        'Pagamento não consultado: loja sem conexão ou com as credenciais recusadas.',
      ),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
    expect(registro.avisos).toEqual([]);
  });

  it('valor diferente do cobrado: log de erro com a loja e o número do pedido, sem lançar', async () => {
    resultado = () =>
      Promise.resolve({
        tipo: 'valor_divergente',
        tenantId: ANA,
        numeroPedido: 12,
        valorCobrado: 3500,
        valorRecebido: 3499,
      });

    await expect(processar()).resolves.toBeUndefined();

    expect(registro.erros).toEqual([
      expect.stringContaining(
        'Pagamento não confirmado: o provedor aprovou um valor diferente do cobrado (cobrado 3500, recebido 3499).',
      ),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('E3-7 b: estorno de pagamento tardio com outro valor: log de erro com a loja, o número do pedido e os dois valores', async () => {
    resultado = () =>
      Promise.resolve({
        tipo: 'estorno_agendado',
        divergencia: {
          tenantId: ANA,
          numeroPedido: 12,
          valorCobrado: 3500,
          valorRecebido: 1,
        },
      });

    await expect(processar()).resolves.toBeUndefined();

    expect(registro.erros).toEqual([
      expect.stringContaining(
        'Pagamento aprovado com valor diferente do cobrado (cobrado 3500, recebido 1): estorno inteiro agendado.',
      ),
    ]);
    expect(registro.erros[0]).toContain(
      `"tenantId":"${ANA}","numeroPedido":12`,
    );
  });

  it('RNF02: a falha do caso de uso (provedor fora) chega ao BullMQ, para o job ser repetido', async () => {
    resultado = () => Promise.reject(new Error('provedor fora'));

    await expect(processar()).rejects.toThrow('provedor fora');
  });
});
