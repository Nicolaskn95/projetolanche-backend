import { CifradorAesGcm } from '../../../../../src/compartilhado/criptografia/cifrador.aes-gcm';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  CredenciaisRecusadas,
  EstornoRecusado,
  ProvedorIndisponivel,
} from '../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { ServicoCredenciaisPix } from '../../../../../src/modulos/pagamentos/aplicacao/servico-credenciais-pix';
import { ServicoPagamentosPix } from '../../../../../src/modulos/pagamentos/aplicacao/servico-pagamentos-pix';
import type { PagamentoPixNovo } from '../../../../../src/modulos/pagamentos/dominio/pagamento-pix';
import { CONFIGURACAO_TESTE } from '../../../../apoio/configuracao-teste';
import { catalogoCom } from '../../../../apoio/catalogo-provedores-pix';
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
  cpfPagador: null,
  nomePagador: 'Maria da Silva',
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
      new ServicoCredenciaisPix(
        lojas,
        catalogoCom(provedor),
        cifrador,
        relogio,
      ),
      catalogoCom(provedor),
      lojas,
      repositorio,
      relogio,
    );
  });

  describe('gerarCobranca (passo 8b)', () => {
    it('cobra com o token da loja, a chave <chave>-<total>, a referência e a validade de 30 minutos', async () => {
      conectar();
      provedor.aoCobrar = () =>
        Promise.resolve({
          idExterno: '555',
          copiaECola: 'copia',
        });

      expect(await servico.gerarCobranca(ANA, COBRANCA)).toEqual({
        provedor: 'mercado_pago',
        idConta: 'conta-1',
        idExterno: '555',
        copiaECola: 'copia',
        expiraEm: new Date('2026-11-21T22:30:00.000Z'),
      });
      expect(provedor.cobrancas).toEqual([
        {
          tokenAcesso: 'acesso-1',
          cobranca: {
            valor: 3500,
            descricao: 'Pedido na Lanche Ana',
            referencia: 'chave-1',
            chaveIdempotencia: 'chave-1-3500',
            expiraEm: new Date('2026-11-21T22:30:00.000Z'),
            cpfPagador: null,
            nomePagador: 'Maria da Silva',
          },
        },
      ]);
    });

    describe('CPF do pagador (R5-5, S5-11)', () => {
      const CPF = '52998224725';
      const comAdaptadorQueExige = (exige: boolean) => {
        provedor = new ProvedorPixFalso('mercado_pago', exige);
        const relogio = new RelogioFixo(AGORA);
        servico = new ServicoPagamentosPix(
          new ServicoCredenciaisPix(
            lojas,
            catalogoCom(provedor),
            cifrador,
            relogio,
          ),
          catalogoCom(provedor),
          lojas,
          repositorio,
          relogio,
        );
        conectar();
      };

      it('adaptador que exige e o CPF veio: repassa na NovaCobranca', async () => {
        comAdaptadorQueExige(true);

        await servico.gerarCobranca(ANA, { ...COBRANCA, cpfPagador: CPF });

        expect(provedor.cobrancas[0].cobranca.cpfPagador).toBe(CPF);
      });

      it('adaptador que exige e o CPF falta: CPF_PAGADOR_OBRIGATORIO, sem chamar o provedor nem gravar', async () => {
        comAdaptadorQueExige(true);

        const erro = await erroDe(servico.gerarCobranca(ANA, COBRANCA));

        expect(erro.codigo).toBe('CPF_PAGADOR_OBRIGATORIO');
        expect(provedor.cobrancas).toEqual([]);
        expect(repositorio.pagamentos).toEqual([]);
      });

      it('adaptador que não exige: o CPF enviado é descartado (null)', async () => {
        comAdaptadorQueExige(false);

        await servico.gerarCobranca(ANA, { ...COBRANCA, cpfPagador: CPF });

        expect(provedor.cobrancas[0].cobranca.cpfPagador).toBeNull();
      });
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

  describe('consultarNoProvedor (seção 11.17, passo 2)', () => {
    it('consulta com o token da loja e devolve a situação e o valor', async () => {
      conectar();
      provedor.aoConsultar = () =>
        Promise.resolve({ situacao: 'aprovado', valor: 3500 });

      expect(
        await servico.consultarNoProvedor(
          ANA,
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).toEqual({
        tipo: 'consultado',
        consultado: { situacao: 'aprovado', valor: 3500 },
      });
      expect(provedor.consultas).toEqual([
        { tokenAcesso: 'acesso-1', idExterno: '555' },
      ]);
    });

    it.each([
      ['sem conexão', null],
      ['com as credenciais recusadas', { credenciaisRecusadasEm: AGORA }],
    ])(
      'RNF13: loja %s: sem_credenciais, sem chamar o provedor',
      async (_caso, extra) => {
        if (extra !== null) conectar(ANA, extra);

        expect(
          await servico.consultarNoProvedor(
            ANA,
            '555',
            'mercado_pago',
            'conta-1',
          ),
        ).toEqual({
          tipo: 'sem_credenciais',
        });
        expect(provedor.consultas).toEqual([]);
      },
    );

    it('o provedor recusa o token: sem_credenciais e a loja fica com as credenciais recusadas', async () => {
      conectar();
      provedor.aoConsultar = () => Promise.reject(new CredenciaisRecusadas());

      expect(
        await servico.consultarNoProvedor(
          ANA,
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).toEqual({
        tipo: 'sem_credenciais',
      });
      expect((await lojas.obter(ANA))?.credenciaisRecusadasEm).toEqual(AGORA);
    });

    it('RNF02: provedor fora, na consulta ou na renovação das credenciais: lança ProvedorIndisponivel, para o job repetir', async () => {
      conectar();
      provedor.aoConsultar = () => Promise.reject(new ProvedorIndisponivel());
      await expect(
        servico.consultarNoProvedor(ANA, '555', 'mercado_pago', 'conta-1'),
      ).rejects.toThrow(ProvedorIndisponivel);

      conectar(ANA, { expiraEm: AGORA });
      provedor.aoRenovar = () => Promise.reject(new ProvedorIndisponivel());
      await expect(
        servico.consultarNoProvedor(ANA, '555', 'mercado_pago', 'conta-1'),
      ).rejects.toThrow(ProvedorIndisponivel);
    });

    it('outro erro do provedor chega como está', async () => {
      conectar();
      provedor.aoConsultar = () => Promise.reject(new Error('inesperado'));

      await expect(
        servico.consultarNoProvedor(ANA, '555', 'mercado_pago', 'conta-1'),
      ).rejects.toThrow('inesperado');
      expect((await lojas.obter(ANA))?.credenciaisRecusadasEm).toBeNull();
    });
  });

  describe('estornarNoProvedor (seção 11.19, passo 2)', () => {
    it('estorna com o token da loja e a chave estorno-<pagamentoId>', async () => {
      conectar();

      expect(
        await servico.estornarNoProvedor(
          ANA,
          'pag-1',
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).toEqual({
        tipo: 'estornado',
      });
      expect(provedor.estornos).toEqual([
        {
          tokenAcesso: 'acesso-1',
          idExterno: '555',
          chaveIdempotencia: 'estorno-pag-1',
        },
      ]);
    });

    it.each([
      ['sem conexão', null],
      ['com as credenciais recusadas', { credenciaisRecusadasEm: AGORA }],
    ])(
      'RNF13: loja %s: sem_credenciais, sem chamar o provedor',
      async (_c, extra) => {
        if (extra !== null) conectar(ANA, extra);

        expect(
          await servico.estornarNoProvedor(
            ANA,
            'pag-1',
            '555',
            'mercado_pago',
            'conta-1',
          ),
        ).toEqual({
          tipo: 'sem_credenciais',
        });
        expect(provedor.estornos).toEqual([]);
      },
    );

    it('o provedor recusa o token: sem_credenciais e a loja fica com as credenciais recusadas', async () => {
      conectar();
      provedor.aoEstornar = () => Promise.reject(new CredenciaisRecusadas());

      expect(
        await servico.estornarNoProvedor(
          ANA,
          'pag-1',
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).toEqual({
        tipo: 'sem_credenciais',
      });
      expect((await lojas.obter(ANA))?.credenciaisRecusadasEm).toEqual(AGORA);
    });

    it('RNF02: provedor fora, ao obter as credenciais ou ao estornar, lança ProvedorIndisponivel', async () => {
      conectar();
      provedor.aoEstornar = () => Promise.reject(new ProvedorIndisponivel());
      await expect(
        servico.estornarNoProvedor(
          ANA,
          'pag-1',
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).rejects.toThrow(ProvedorIndisponivel);

      conectar(ANA, { expiraEm: AGORA });
      provedor.aoRenovar = () => Promise.reject(new ProvedorIndisponivel());
      await expect(
        servico.estornarNoProvedor(
          ANA,
          'pag-1',
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).rejects.toThrow(ProvedorIndisponivel);
    });

    it('estorno recusado pelo provedor chega como EstornoRecusado, sem marcar credenciais', async () => {
      conectar();
      provedor.aoEstornar = () => Promise.reject(new EstornoRecusado());

      await expect(
        servico.estornarNoProvedor(
          ANA,
          'pag-1',
          '555',
          'mercado_pago',
          'conta-1',
        ),
      ).rejects.toThrow(EstornoRecusado);
      expect((await lojas.obter(ANA))?.credenciaisRecusadasEm).toBeNull();
    });
  });

  describe('buscarPorId e listarParaVarredura (seção 11.18)', () => {
    const NOVO: PagamentoPixNovo = {
      pedidoId: 'pedido-1',
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: '555',
      copiaECola: 'copia',
      expiraEm: new Date('2026-11-21T21:58:00.000Z'),
      valor: 3500,
    };

    it('RNF14: o pagamento só é achado pela loja dona', async () => {
      conectar();
      await servico.registrar(ANA, NOVO);
      const { id } = (await servico.buscarPorPedido(ANA, 'pedido-1'))!;

      expect((await servico.buscarPorId(ANA, id))?.pedidoId).toBe('pedido-1');
      expect(await servico.buscarPorId(BETO, id)).toBeNull();
    });

    it('lista o pendente vencido há mais de 1 minuto e o estorno_pendente, de qualquer loja, com a loja dona', async () => {
      conectar();
      conectar(BETO);
      await servico.registrar(ANA, NOVO);
      await servico.registrar(BETO, {
        ...NOVO,
        pedidoId: 'pedido-2',
        idExterno: '556',
      });
      const { id } = (await servico.buscarPorPedido(BETO, 'pedido-2'))!;
      await servico.mudarSituacao(BETO, id, {
        de: 'pendente',
        para: 'estorno_pendente',
        em: AGORA,
      });

      const lista = await servico.listarParaVarredura(AGORA);

      expect(lista.map((p) => [p.tenantId, p.pedidoId, p.situacao])).toEqual([
        [ANA, 'pedido-1', 'pendente'],
        [BETO, 'pedido-2', 'estorno_pendente'],
      ]);
    });

    it('o pendente vencido há menos de 1 minuto fica para o job agendado', async () => {
      conectar();
      await servico.registrar(ANA, {
        ...NOVO,
        expiraEm: new Date('2026-11-21T21:59:30.000Z'),
      });

      expect(await servico.listarParaVarredura(AGORA)).toEqual([]);
    });
  });

  describe('buscarPorIdExternoDaNotificacao e mudarSituacao', () => {
    const NOVO: PagamentoPixNovo = {
      pedidoId: 'pedido-1',
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: '555',
      copiaECola: 'copia',
      expiraEm: new Date('2026-11-21T22:15:00.000Z'),
      valor: 3500,
    };

    it('acha o pagamento pelo provedor e pelo idExterno, com a loja dele', async () => {
      conectar(BETO);
      await servico.registrar(BETO, NOVO);

      expect(
        await servico.buscarPorIdExternoDaNotificacao('mercado_pago', '555'),
      ).toMatchObject({ ...NOVO, tenantId: BETO, situacao: 'pendente' });
      expect(
        await servico.buscarPorIdExternoDaNotificacao('mercado_pago', '999'),
      ).toBeNull();
    });

    it('muda a situação só se ela ainda for a lida, e só na loja dona (RNF10, RNF14)', async () => {
      conectar();
      await servico.registrar(ANA, NOVO);
      const pagamento = await servico.buscarPorPedido(ANA, 'pedido-1');
      const mudanca = {
        de: 'pendente',
        para: 'aprovado',
        em: AGORA,
      } as const;

      expect(await servico.mudarSituacao(BETO, pagamento!.id, mudanca)).toBe(
        false,
      );
      expect(await servico.mudarSituacao(ANA, pagamento!.id, mudanca)).toBe(
        true,
      );
      expect(await servico.mudarSituacao(ANA, pagamento!.id, mudanca)).toBe(
        false,
      );
      expect((await servico.buscarPorPedido(ANA, 'pedido-1'))?.situacao).toBe(
        'aprovado',
      );
    });
  });
});
