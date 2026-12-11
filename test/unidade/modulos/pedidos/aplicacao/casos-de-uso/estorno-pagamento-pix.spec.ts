import { CifradorAesGcm } from '../../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  CredenciaisRecusadas,
  EstornoRecusado,
  ProvedorIndisponivel,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { ServicoCredenciaisPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from '../../../../../../src/modulos/pagamentos/aplicacao/servico-pagamentos-pix';
import { EstornarPagamentoPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/estornar-pagamento-pix.caso-de-uso';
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

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const AGORA = new Date('2026-11-21T22:30:00.000Z');

describe('job estornar-pagamento (seção 11.19; RF26, RNF02, RNF14)', () => {
  let lojas: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let pagamentos: RepositorioPagamentosMemoria;
  let pedidos: RepositorioPedidosMemoria;
  let notificador: NotificadorPedidosMemoria;
  let estornar: EstornarPagamentoPix;

  function conectar(tenantId = ANA, extra: object = {}): void {
    const cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    lojas.conectarPix(tenantId, {
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      tokenAcessoCifrado: cifrador.cifrar(`acesso-${tenantId}`),
      tokenRenovacaoCifrado: cifrador.cifrar('renovacao'),
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
      ...extra,
    });
  }

  /** Pedido recusado com o pagamento na situação pedida, na loja `tenantId`; devolve o id do pagamento. */
  async function semear(
    situacao = 'estorno_pendente',
    tenantId = ANA,
  ): Promise<string> {
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        id: 'pedido-1',
        status: 'recusado',
        formaPagamento: 'pix',
        historicoStatus: [{ status: 'recusado', em: AGORA }],
      }),
      tenantId,
    });
    await pagamentos.inserir(tenantId, {
      pedidoId: 'pedido-1',
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: 'ext-1',
      copiaECola: 'copia-secreta',
      expiraEm: AGORA,
      valor: 3500,
    });
    const indice = pagamentos.pagamentos.length - 1;
    pagamentos.pagamentos[indice] = {
      ...pagamentos.pagamentos[indice],
      situacao: situacao as 'estorno_pendente',
    };
    return pagamentos.pagamentos[indice].id;
  }

  const situacaoDe = (indice = 0) => pagamentos.pagamentos[indice].situacao;

  beforeEach(() => {
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [{ id: ANA } as never, { id: BETO } as never];
    provedor = new ProvedorPixFalso();
    pagamentos = new RepositorioPagamentosMemoria();
    pedidos = new RepositorioPedidosMemoria();
    notificador = new NotificadorPedidosMemoria();
    const relogio = new RelogioFixo(AGORA);
    const cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    const servico = new ServicoPagamentosPix(
      new ServicoCredenciaisPix(
        lojas,
        catalogoCom(provedor),
        cifrador,
        relogio,
      ),
      catalogoCom(provedor),
      lojas,
      pagamentos,
      relogio,
    );
    estornar = new EstornarPagamentoPix(servico, pedidos, notificador, relogio);
  });

  describe('executar', () => {
    it('estorna integralmente com a chave estorno-<id>, passa a estornado e avisa uma vez', async () => {
      conectar();
      const id = await semear();

      expect(await estornar.executar(ANA, id)).toEqual({ tipo: 'estornado' });

      expect(provedor.estornos).toEqual([
        {
          tokenAcesso: `acesso-${ANA}`,
          idExterno: 'ext-1',
          chaveIdempotencia: `estorno-${id}`,
        },
      ]);
      expect(situacaoDe()).toBe('estornado');
      expect(notificador.atualizados).toHaveLength(1);
      expect(notificador.pagamentosAvisados).toEqual([
        expect.objectContaining({ situacao: 'estornado' }),
      ]);
    });

    it.each(['pendente', 'aprovado', 'estornado', 'estorno_falhou'])(
      'pagamento %s: fim, sem chamar o provedor',
      async (situacao) => {
        conectar();
        const id = await semear(situacao);

        expect(await estornar.executar(ANA, id)).toEqual({
          tipo: 'sem_efeito',
        });
        expect(provedor.estornos).toEqual([]);
        expect(notificador.atualizados).toEqual([]);
      },
    );

    it('pagamento inexistente ou sem pedido: sem efeito', async () => {
      conectar();
      expect(await estornar.executar(ANA, 'nao-existe')).toEqual({
        tipo: 'sem_efeito',
      });
      const id = await semear();
      pedidos.pedidos = [];
      expect(await estornar.executar(ANA, id)).toEqual({ tipo: 'sem_efeito' });
      expect(provedor.estornos).toEqual([]);
    });

    it('RNF14: job com o tenantId de outra loja não toca o pagamento', async () => {
      conectar();
      conectar(BETO);
      const id = await semear('estorno_pendente', ANA);

      expect(await estornar.executar(BETO, id)).toEqual({ tipo: 'sem_efeito' });

      expect(situacaoDe()).toBe('estorno_pendente');
      expect(provedor.estornos).toEqual([]);
    });

    it('RNF02: provedor fora ou estorno recusado lança e o pagamento continua pendente de estorno', async () => {
      conectar();
      const id = await semear();
      provedor.aoEstornar = () => Promise.reject(new ProvedorIndisponivel());
      await expect(estornar.executar(ANA, id)).rejects.toThrow(
        ProvedorIndisponivel,
      );
      provedor.aoEstornar = () => Promise.reject(new EstornoRecusado());
      await expect(estornar.executar(ANA, id)).rejects.toThrow(EstornoRecusado);

      expect(situacaoDe()).toBe('estorno_pendente');
      expect(notificador.atualizados).toEqual([]);
    });

    it('repetir depois do sucesso não estorna nem avisa de novo', async () => {
      conectar();
      const id = await semear();
      await estornar.executar(ANA, id);

      await estornar.executar(ANA, id);

      expect(provedor.estornos).toHaveLength(1);
      expect(notificador.atualizados).toHaveLength(1);
    });

    it('outra execução mudou o pagamento durante o estorno: sem efeito e sem aviso', async () => {
      conectar();
      const id = await semear();
      provedor.aoEstornar = () => {
        pagamentos.pagamentos[0] = {
          ...pagamentos.pagamentos[0],
          situacao: 'estornado',
        };
        return Promise.resolve();
      };

      expect(await estornar.executar(ANA, id)).toEqual({ tipo: 'sem_efeito' });
      expect(notificador.atualizados).toEqual([]);
    });

    it.each([
      ['sem conexão', null],
      ['com as credenciais recusadas', { credenciaisRecusadasEm: AGORA }],
    ])(
      'loja %s: estorno_falhou direto, sem chamar o provedor, com o aviso e os dados do log',
      async (_caso, extra) => {
        if (extra !== null) conectar(ANA, extra);
        const id = await semear();

        expect(await estornar.executar(ANA, id)).toEqual({
          tipo: 'falhou',
          tenantId: ANA,
          numeroPedido: 12,
        });

        expect(situacaoDe()).toBe('estorno_falhou');
        expect(provedor.estornos).toEqual([]);
        expect(notificador.pagamentosAvisados).toEqual([
          expect.objectContaining({ situacao: 'estorno_falhou' }),
        ]);
      },
    );

    it('o provedor recusa o token: estorno_falhou direto', async () => {
      conectar();
      const id = await semear();
      provedor.aoEstornar = () => Promise.reject(new CredenciaisRecusadas());

      expect(await estornar.executar(ANA, id)).toMatchObject({
        tipo: 'falhou',
      });
      expect(situacaoDe()).toBe('estorno_falhou');
    });
  });

  describe('registrarFalha (última tentativa esgotada)', () => {
    it('estorno_pendente passa a estorno_falhou, avisa e devolve a loja e o número do pedido', async () => {
      const id = await semear();

      expect(await estornar.registrarFalha(ANA, id)).toEqual({
        tipo: 'falhou',
        tenantId: ANA,
        numeroPedido: 12,
      });

      expect(situacaoDe()).toBe('estorno_falhou');
      expect(notificador.atualizados).toHaveLength(1);
    });

    it('já estornado: sem efeito e sem aviso', async () => {
      const id = await semear('estornado');

      expect(await estornar.registrarFalha(ANA, id)).toEqual({
        tipo: 'sem_efeito',
      });
      expect(situacaoDe()).toBe('estornado');
      expect(notificador.atualizados).toEqual([]);
    });

    it('RNF14: tenantId de outra loja não muda o pagamento', async () => {
      const id = await semear('estorno_pendente', ANA);

      expect(await estornar.registrarFalha(BETO, id)).toEqual({
        tipo: 'sem_efeito',
      });
      expect(situacaoDe()).toBe('estorno_pendente');
    });
  });
});
