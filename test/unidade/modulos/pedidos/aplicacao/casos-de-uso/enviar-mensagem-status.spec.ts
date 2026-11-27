import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { EnviarMensagemStatus } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-status.caso-de-uso';
import type { LojasParaPedido } from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-pedido.porta';
import { EnvioWhatsappMemoria } from '../../../../../apoio/envio-whatsapp.memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('EnviarMensagemStatus (RF07; seção 11.24)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let envio: EnvioWhatsappMemoria;
  let caso: EnviarMensagemStatus;

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    envio = new EnvioWhatsappMemoria();
    const lojas = {
      obter: (tenantId: string) =>
        Promise.resolve({
          nome: tenantId === ANA ? 'Lanche Ana' : 'Lanche Beto',
          slug: tenantId === ANA ? 'ana' : 'beto',
        }),
    } as unknown as LojasParaPedido;
    caso = new EnviarMensagemStatus(
      pedidos,
      lojas,
      envio,
      'https://app.exemplo',
    );
    pedidos.pedidos.push({
      ...pedidoDeTeste({ tokenAcompanhamento: 'TOK' }),
      tenantId: ANA,
    });
  });

  it('envia ao WhatsApp do cliente o texto do status do job, com o link', async () => {
    const resultado = await caso.executar(ANA, 'pedido-1', 'em_preparo');

    expect(resultado).toEqual({ decisao: 'concluir', numeroPedido: 12 });
    expect(envio.envios).toEqual([
      {
        tenantId: ANA,
        telefone: '13999990000',
        texto:
          'Lanche Ana: seu pedido #12 está em preparo.\nAcompanhe: https://app.exemplo/ana/pedidos/TOK',
      },
    ]);
  });

  it('o texto é o do status do job, mesmo com o pedido já adiante', async () => {
    pedidos.pedidos[0] = { ...pedidos.pedidos[0], status: 'saiu_para_entrega' };
    await caso.executar(ANA, 'pedido-1', 'novo');
    expect(envio.envios[0].texto).toMatch(
      /^Lanche Ana: recebemos seu pedido #12\./,
    );
  });

  it('traz previsão e motivo gravados no pedido', async () => {
    pedidos.pedidos[0] = {
      ...pedidos.pedidos[0],
      previsaoEm: new Date('2026-11-20T23:45:00.000Z'),
      motivoCancelamento: 'Cancelado pelo cliente.',
    };
    await caso.executar(ANA, 'pedido-1', 'confirmado');
    await caso.executar(ANA, 'pedido-1', 'cancelado');
    expect(envio.envios[0].texto).toContain('confirmado. Previsão: 20:45.');
    expect(envio.envios[1].texto).toContain(
      'cancelado.\nMotivo: Cancelado pelo cliente.',
    );
  });

  it.each([
    ['sem_conexao', 'informar'],
    ['numero_invalido', 'avisar'],
    ['indisponivel', 'repetir'],
  ] as const)('resultado %s: decisão %s', async (resultado, decisao) => {
    envio.resultado = resultado;
    expect(await caso.executar(ANA, 'pedido-1', 'novo')).toEqual({
      decisao,
      numeroPedido: 12,
    });
  });

  it('pedido de outra loja não é lido nem enviado (RNF14)', async () => {
    expect(await caso.executar(BETO, 'pedido-1', 'novo')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('pedido inexistente: nada é enviado', async () => {
    expect(await caso.executar(ANA, 'nao-existe', 'novo')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('cliente anonimizado (WhatsApp nulo): nada é enviado', async () => {
    pedidos.pedidos[0] = {
      ...pedidos.pedidos[0],
      cliente: { nome: 'Anonimizado', whatsapp: null as unknown as string },
    };
    expect(await caso.executar(ANA, 'pedido-1', 'novo')).toBeNull();
    expect(envio.envios).toEqual([]);
  });
});
