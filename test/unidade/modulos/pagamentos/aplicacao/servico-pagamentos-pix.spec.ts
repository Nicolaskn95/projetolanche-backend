import { CifradorAesGcm } from '../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
} from '../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { ServicoCredenciaisPix } from '../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from '../../../../../src/modulos/pagamentos/aplicacao/servico-pagamentos-pix';
import type { PagamentoPixNovo } from '../../../../../src/modulos/pagamentos/dominio/pagamento-pix';
import { CONFIGURACAO_TESTE } from '../../../../apoio/configuracao-teste';
import { ProvedorPixFalso } from '../../../../apoio/provedor-pix.falso';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import { RepositorioLojasMemoria } from '../../../../apoio/repositorio-lojas.memoria';
import { RepositorioPagamentosMemoria } from '../../../../apoio/repositorio-pagamentos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const AGORA = new Date('2026-11-21T22:00:00.000Z');
const COBRANCA = {
  valor: 3500,
  descricao: 'Pedido na Lanche Ana',
  chaveIdempotencia: 'chave-1',
};

async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
  const erro: unknown = await promessa.catch((e: unknown) => e);
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return erro as ErroAplicacao;
}

describe('ServicoPagamentosPix (porta PagamentosPix; seções 11.15 e 11.16)', () => {
  let lojas: RepositorioLojasMemoria;
  let provedor: ProvedorPixFalso;
  let repositorio: RepositorioPagamentosMemoria;
  let cifrador: CifradorAesGcm;
  let servico: ServicoPagamentosPix;

  function conectar(tenantId = ANA, extra: object = {}): void {
    lojas.conectarPix(tenantId, {
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      tokenAcessoCifrado: cifrador.cifrar('acesso-1'),
      tokenRenovacaoCifrado: cifrador.cifrar('renovacao-1'),
      expiraEm: new Date('2027-05-20T00:00:00.000Z'),
      conectadoEm: new Date('2026-11-01T00:00:00.000Z'),
      credenciaisRecusadasEm: null,
      ...extra,
    });
  }

  beforeEach(() => {
    lojas = new RepositorioLojasMemoria();
    lojas.lojas = [{ id: ANA } as never, { id: BETO } as never];
    provedor = new ProvedorPixFalso();
    repositorio = new RepositorioPagamentosMemoria();
    cifrador = new CifradorAesGcm(
      CONFIGURACAO_TESTE.criptografiaChaveCredenciais,
    );
    const relogio = new RelogioFixo(AGORA);
    servico = new ServicoPagamentosPix(
      new ServicoCredenciaisPix(lojas, provedor, cifrador, relogio),
      provedor,
      lojas,
      repositorio,
      relogio,
    );
  });

  describe('gerarCobranca (passo 8b)', () => {
    it('cobra com o token da loja, a chave <chave>-<total>, a referência e a validade de 15 minutos', async () => {
      conectar();
      provedor.aoCobrar = () =>
        Promise.resolve({
          idExterno: '555',
          copiaECola: 'copia',
          expiraEm: new Date('2026-11-21T22:14:59.000Z'),
        });

      expect(await servico.gerarCobranca(ANA, COBRANCA)).toEqual({
        provedor: 'mercado_pago',
        idConta: 'conta-1',
        idExterno: '555',
        copiaECola: 'copia',
        expiraEm: new Date('2026-11-21T22:14:59.000Z'),
      });
      expect(provedor.cobrancas).toEqual([
        {
          tokenAcesso: 'acesso-1',
          cobranca: {
            valor: 3500,
            descricao: 'Pedido na Lanche Ana',
            referencia: 'chave-1',
            chaveIdempotencia: 'chave-1-3500',
            expiraEm: new Date('2026-11-21T22:15:00.000Z'),
          },
        },
      ]);
    });

    it('RF29: loja sem conexão ou com as credenciais recusadas: PIX_INDISPONIVEL sem chamar o provedor', async () => {
      expect((await erroDe(servico.gerarCobranca(ANA, COBRANCA))).codigo).toBe(
        'PIX_INDISPONIVEL',
      );
      conectar(ANA, { credenciaisRecusadasEm: AGORA });
      const erro = await erroDe(servico.gerarCobranca(ANA, COBRANCA));

      expect(erro.codigo).toBe('PIX_INDISPONIVEL');
      expect(erro.detalhes).toEqual([
        {
          campo: 'pagamento.forma',
          mensagem: 'Escolha outra forma de pagamento.',
        },
      ]);
      expect(provedor.cobrancas).toEqual([]);
    });

    it('renovação das credenciais com o provedor fora: PROVEDOR_PIX_INDISPONIVEL sem cobrar', async () => {
      conectar(ANA, { expiraEm: AGORA });
      provedor.aoRenovar = () => Promise.reject(new ProvedorIndisponivel());

      const erro = await erroDe(servico.gerarCobranca(ANA, COBRANCA));

      expect(erro.codigo).toBe('PROVEDOR_PIX_INDISPONIVEL');
      expect(erro.message).toBe(
        'Não foi possível gerar o PIX agora. Tente de novo ou escolha outra forma de pagamento.',
      );
      expect(provedor.cobrancas).toEqual([]);
    });

    it('provedor fora ou lento na cobrança: PROVEDOR_PIX_INDISPONIVEL e a conexão fica como está', async () => {
      conectar();
      provedor.aoCobrar = () => Promise.reject(new ProvedorIndisponivel());

      expect((await erroDe(servico.gerarCobranca(ANA, COBRANCA))).codigo).toBe(
        'PROVEDOR_PIX_INDISPONIVEL',
      );
      expect((await lojas.obter(ANA))?.credenciaisRecusadasEm).toBeNull();
    });

    it('RF29: credenciais recusadas na cobrança gravam credenciaisRecusadasEm e respondem PIX_INDISPONIVEL', async () => {
      conectar();
      provedor.aoCobrar = () => Promise.reject(new CredenciaisRecusadas());

      expect((await erroDe(servico.gerarCobranca(ANA, COBRANCA))).codigo).toBe(
        'PIX_INDISPONIVEL',
      );
      expect((await lojas.obter(ANA))?.credenciaisRecusadasEm).toEqual(AGORA);
    });

    it('erro inesperado do provedor chega a quem chamou sem mudança', async () => {
      conectar();
      const inesperado = new Error('inesperado');
      provedor.aoCobrar = () => Promise.reject(inesperado);

      await expect(servico.gerarCobranca(ANA, COBRANCA)).rejects.toBe(
        inesperado,
      );
    });
  });

  describe('registrar (passo 9) e buscarPorPedido', () => {
    const NOVO: PagamentoPixNovo = {
      pedidoId: 'pedido-1',
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: '555',
      copiaECola: 'copia',
      expiraEm: new Date('2026-11-21T22:15:00.000Z'),
      valor: 3500,
    };

    it('com a mesma conta: reserva a conexão, grava pendente e o pedido acha o pagamento', async () => {
      conectar();

      expect(await servico.registrar(ANA, NOVO)).toBe(true);
      expect(lojas.pedidosGravados.get(ANA)).toBe(1);
      expect(await servico.buscarPorPedido(ANA, 'pedido-1')).toEqual({
        ...NOVO,
        id: expect.any(String) as string,
        situacao: 'pendente',
      });
    });

    it('seção 11.15: loja desconectada ou com outra conta depois da cobrança: false e nada gravado', async () => {
      expect(await servico.registrar(ANA, NOVO)).toBe(false);
      conectar(ANA, { idConta: 'conta-2' });

      expect(await servico.registrar(ANA, NOVO)).toBe(false);
      expect(repositorio.pagamentos).toEqual([]);
      expect(lojas.pedidosGravados.size).toBe(0);
    });

    it('RNF14: o pagamento de uma loja não é achado com outro tenantId', async () => {
      conectar();
      await servico.registrar(ANA, NOVO);

      expect(await servico.buscarPorPedido(BETO, 'pedido-1')).toBeNull();
    });
  });
});
