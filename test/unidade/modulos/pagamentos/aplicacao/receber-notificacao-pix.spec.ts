import { ReceberNotificacaoPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/receber-notificacao-pix.caso-de-uso';
import type { FilaNotificacoesPix } from '../../../../../src/modulos/pagamentos/aplicacao/portas/fila-notificacoes-pix.porta';
import type { NotificacaoDePagamento } from '../../../../../src/modulos/pagamentos/aplicacao/portas/pagamentos-pix.porta';
import type { RequisicaoNotificacao } from '../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { catalogoCom } from '../../../../apoio/catalogo-provedores-pix';
import { ProvedorPixFalso } from '../../../../apoio/provedor-pix.falso';

const REQUISICAO: RequisicaoNotificacao = {
  cabecalhos: { 'x-signature': 'ts=1,v1=abc' },
  consulta: { 'data.id': '555', type: 'payment' },
  corpoBruto: Buffer.from('{"data":{"id":"555"}}'),
};

class FilaFalsa implements FilaNotificacoesPix {
  readonly enfileiradas: NotificacaoDePagamento[] = [];
  falhar = false;

  enfileirar(notificacao: NotificacaoDePagamento): Promise<void> {
    if (this.falhar) return Promise.reject(new Error('Redis fora'));
    this.enfileiradas.push(notificacao);
    return Promise.resolve();
  }
}

describe('ReceberNotificacaoPix (seção 11.17, "Rota")', () => {
  let provedor: ProvedorPixFalso;
  let pagbank: ProvedorPixFalso;
  let fila: FilaFalsa;
  let caso: ReceberNotificacaoPix;

  beforeEach(() => {
    provedor = new ProvedorPixFalso();
    pagbank = new ProvedorPixFalso('pagbank');
    fila = new FilaFalsa();
    caso = new ReceberNotificacaoPix(catalogoCom(provedor, pagbank), fila);
  });

  it('RNF08: notificação inválida: invalida, sem enfileirar', async () => {
    provedor.aoValidar = () => ({ tipo: 'invalida' });

    expect(await caso.executar('mercado_pago', REQUISICAO)).toBe('invalida');
    expect(fila.enfileiradas).toEqual([]);
    expect(provedor.notificacoes).toEqual([REQUISICAO]);
  });

  it('válida de outro tipo: recebida, sem enfileirar', async () => {
    provedor.aoValidar = () => ({ tipo: 'ignorar' });

    expect(await caso.executar('mercado_pago', REQUISICAO)).toBe('recebida');
    expect(fila.enfileiradas).toEqual([]);
  });

  it('válida de pagamento: enfileira { provedor, idExterno } e recebe', async () => {
    provedor.aoValidar = () => ({ tipo: 'pagamento', idExterno: '555' });

    expect(await caso.executar('mercado_pago', REQUISICAO)).toBe('recebida');
    expect(fila.enfileiradas).toEqual([
      { provedor: 'mercado_pago', idExterno: '555' },
    ]);
  });

  it('fila fora do ar: a falha chega a quem chamou, para o provedor tentar de novo', async () => {
    provedor.aoValidar = () => ({ tipo: 'pagamento', idExterno: '555' });
    fila.falhar = true;

    await expect(caso.executar('mercado_pago', REQUISICAO)).rejects.toThrow(
      'Redis fora',
    );
  });

  it('S5-1: valida e enfileira com o adaptador do provedor da rota, com o corpo bruto', async () => {
    pagbank.aoValidar = () => ({ tipo: 'pagamento', idExterno: 'ORDE_1' });

    expect(await caso.executar('pagbank', REQUISICAO)).toBe('recebida');
    expect(fila.enfileiradas).toEqual([
      { provedor: 'pagbank', idExterno: 'ORDE_1' },
    ]);
    expect(pagbank.notificacoes).toEqual([REQUISICAO]);
    expect(provedor.notificacoes).toEqual([]);
  });

  it('S5-1: provedor sem adaptador: invalida, sem enfileirar', async () => {
    const semPagBank = new ReceberNotificacaoPix(catalogoCom(provedor), fila);

    expect(await semPagBank.executar('pagbank', REQUISICAO)).toBe('invalida');
    expect(fila.enfileiradas).toEqual([]);
  });
});
