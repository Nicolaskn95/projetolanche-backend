import {
  lojaPublicaSchema,
  type EnderecoLoja,
} from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoLojasPublicas } from '../../../../../src/modulos/lojas/aplicacao/servico-lojas-publicas';
import { novaLoja } from '../../../../../src/modulos/lojas/dominio/loja';
import {
  gravacaoImagensEmMemoria,
  URL_IMAGENS_TESTE,
} from '../../../../apoio/gravacao-imagens.memoria';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import {
  CONEXAO_PIX_DE_TESTE,
  RepositorioLojasMemoria,
} from '../../../../apoio/repositorio-lojas.memoria';

const LIGADO = {
  ativo: true,
  provedor: 'mercado_pago',
  exigeCpfPagador: false,
} as const;

const DESLIGADO = {
  ativo: false,
  provedor: 'mercado_pago',
  exigeCpfPagador: false,
} as const;

const ENDERECO: EnderecoLoja = {
  cep: '01310100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  complemento: null,
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};

/** Sábado, 14/11/2026, 19:30 em São Paulo. */
const SABADO_19H30 = new Date('2026-11-14T22:30:00.000Z');
/** Domingo, 15/11/2026, 00:00 em São Paulo. */
const DOMINGO_0H = new Date('2026-11-15T03:00:00.000Z');

async function codigoDoErro(promessa: Promise<unknown>): Promise<unknown> {
  const erro: unknown = await promessa.catch((e: unknown) => e);
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return (erro as ErroAplicacao).codigo;
}

describe('ServicoLojasPublicas (loja vista pelo cliente final, pelo slug)', () => {
  let repositorio: RepositorioLojasMemoria;
  let relogio: RelogioFixo;
  let servico: ServicoLojasPublicas;

  beforeEach(() => {
    repositorio = new RepositorioLojasMemoria();
    relogio = new RelogioFixo(SABADO_19H30);
    servico = new ServicoLojasPublicas(
      repositorio,
      gravacaoImagensEmMemoria().gravacao,
      relogio,
    );
  });

  const cadastrar = (slug: string) =>
    repositorio.inserir(novaLoja({ nome: `Lanche ${slug}`, slug }));

  it('troca o slug pelo tenantId da loja dele', async () => {
    const ana = await cadastrar('ana');
    const beto = await cadastrar('beto');

    expect(await servico.porSlug('ana')).toBe(ana.id);
    expect(await servico.porSlug('beto')).toBe(beto.id);
  });

  it('responde LOJA_NAO_ENCONTRADA para slug sem loja', async () => {
    await cadastrar('ana');

    expect(await codigoDoErro(servico.porSlug('outra'))).toBe(
      'LOJA_NAO_ENCONTRADA',
    );
  });

  it('devolve os dados públicos da loja, com cor e URL do logo dela', async () => {
    const ana = await cadastrar('ana');
    await cadastrar('beto');
    await repositorio.atualizar(ana.id, {
      corPrincipal: '#123ABC',
      padraoFundo: 'listras',
      estiloCabecalho: 'cartao',
      telefone: '11987654321',
    });
    await repositorio.substituirLogo(ana.id, `${ana.id}/logo/x.webp`);
    await repositorio.substituirCapa(ana.id, `${ana.id}/capa/y.webp`);

    const loja = await servico.obter(ana.id, LIGADO);

    expect(lojaPublicaSchema.parse(loja)).toEqual(loja);
    expect(loja).toEqual({
      nome: 'Lanche ana',
      slug: 'ana',
      logoUrl: `${URL_IMAGENS_TESTE}/${ana.id}/logo/x.webp`,
      corPrincipal: '#123ABC',
      padraoFundo: 'listras',
      estiloCabecalho: 'cartao',
      capaUrl: `${URL_IMAGENS_TESTE}/${ana.id}/capa/y.webp`,
      telefone: '11987654321',
      endereco: null,
      horarios: ana.horarios,
      aberta: false,
      recebendoPedidos: false,
      motivoIndisponibilidade: 'sem_endereco',
      proximaAberturaEm: null,
      pedidoMinimo: 0,
      tempoEstimadoEntregaMinutos: null,
      tempoEstimadoRetiradaMinutos: null,
      pixDisponivel: false,
      pixExigeCpf: false,
      whatsappConectado: false,
      modoEntrega: 'bairro',
    });
  });

  it('devolve o modo de entrega da loja e nunca o ponto dela (p2, p11)', async () => {
    const ana = await cadastrar('ana');
    await repositorio.atualizar(ana.id, {
      modoEntrega: 'raio',
      pontoLoja: { latitude: -23.55, longitude: -46.63 },
    });

    const loja = await servico.obter(ana.id, LIGADO);

    expect(loja.modoEntrega).toBe('raio');
    expect(loja).not.toHaveProperty('pontoLoja');
  });

  it.each([
    ['sem conexão', null, false],
    ['conectada', CONEXAO_PIX_DE_TESTE, true],
    [
      'com as credenciais recusadas',
      {
        ...CONEXAO_PIX_DE_TESTE,
        credenciaisRecusadasEm: new Date('2026-11-14T00:00:00.000Z'),
      },
      false,
    ],
  ])('RF29: pixDisponivel com a loja %s', async (_caso, conexao, esperado) => {
    const id = (await cadastrar('ana')).id;
    repositorio.conectarPix(id, conexao);

    expect((await servico.obter(id, LIGADO)).pixDisponivel).toBe(esperado);
  });

  it.each([true, false])(
    'R6-10: whatsappConectado %s conforme a conexão da loja',
    async (conectado) => {
      const id = (await cadastrar('ana')).id;
      repositorio.conectarWhatsapp(id, conectado);

      expect((await servico.obter(id, LIGADO)).whatsappConectado).toBe(
        conectado,
      );
    },
  );

  it('R5-5: pixExigeCpf true só com o PIX disponível e o provedor da plataforma exigindo o CPF', async () => {
    const id = (await cadastrar('ana')).id;
    repositorio.conectarPix(id, CONEXAO_PIX_DE_TESTE);
    const exigente = { ...LIGADO, exigeCpfPagador: true };

    expect((await servico.obter(id, exigente)).pixExigeCpf).toBe(true);
    expect((await servico.obter(id, LIGADO)).pixExigeCpf).toBe(false);
    expect(
      (await servico.obter(id, { ...DESLIGADO, exigeCpfPagador: true }))
        .pixExigeCpf,
    ).toBe(false);
  });

  it('E6-11 (a): com o PIX da plataforma desligado, a loja conectada traz pixDisponivel false; religar volta a true', async () => {
    const id = (await cadastrar('ana')).id;
    repositorio.conectarPix(id, CONEXAO_PIX_DE_TESTE);

    expect((await servico.obter(id, DESLIGADO)).pixDisponivel).toBe(false);
    expect((await servico.obter(id, LIGADO)).pixDisponivel).toBe(true);
  });

  it('RF25: traz o pedido mínimo e os tempos estimados gravados pelo lojista', async () => {
    const ana = await cadastrar('ana');
    await repositorio.atualizar(ana.id, {
      pedidoMinimo: 3000,
      tempoEstimadoEntregaMinutos: 45,
      tempoEstimadoRetiradaMinutos: 20,
    });

    expect(await servico.obter(ana.id, LIGADO)).toMatchObject({
      pedidoMinimo: 3000,
      tempoEstimadoEntregaMinutos: 45,
      tempoEstimadoRetiradaMinutos: 20,
    });
  });

  describe('disponibilidade para pedidos (RF20, RF24), pelo relógio', () => {
    const disponibilidade = async (tenantId: TenantId) => {
      const loja = lojaPublicaSchema.parse(
        await servico.obter(tenantId, LIGADO),
      );
      return {
        aberta: loja.aberta,
        recebendoPedidos: loja.recebendoPedidos,
        motivoIndisponibilidade: loja.motivoIndisponibilidade,
        proximaAberturaEm: loja.proximaAberturaEm,
      };
    };

    async function lojaComEndereco(sabado: string[]): Promise<TenantId> {
      const ana = await cadastrar('ana');
      await repositorio.atualizar(ana.id, {
        endereco: ENDERECO,
        horarios: {
          ...ana.horarios,
          sabado: sabado.map((faixa) => {
            const [abertura, fechamento] = faixa.split('-');
            return { abertura, fechamento };
          }),
        },
      });
      return ana.id;
    }

    it('dentro do horário e sem pausa: recebe pedidos', async () => {
      const id = await lojaComEndereco(['18:00-23:00']);

      expect(await disponibilidade(id)).toEqual({
        aberta: true,
        recebendoPedidos: true,
        motivoIndisponibilidade: null,
        proximaAberturaEm: null,
      });
    });

    it('fora do horário: fechada, com a próxima abertura em ISO 8601 UTC', async () => {
      const id = await lojaComEndereco(['21:00-23:00']);

      expect(await disponibilidade(id)).toEqual({
        aberta: false,
        recebendoPedidos: false,
        motivoIndisponibilidade: 'fechada',
        proximaAberturaEm: '2026-11-15T00:00:00.000Z',
      });
    });

    it('pausada dentro do horário: aberta continua sendo só o horário', async () => {
      const id = await lojaComEndereco(['18:00-23:00']);
      await repositorio.atualizar(id, { pausada: true });

      expect(await disponibilidade(id)).toEqual({
        aberta: true,
        recebendoPedidos: false,
        motivoIndisponibilidade: 'pausada',
        proximaAberturaEm: null,
      });
    });
  });

  it('marca a loja aberta dentro do horário e fechada fora dele, pelo relógio', async () => {
    const ana = await cadastrar('ana');
    await repositorio.atualizar(ana.id, {
      horarios: {
        ...ana.horarios,
        sabado: [{ abertura: '18:00', fechamento: '23:00' }],
      },
    });

    expect((await servico.obter(ana.id, LIGADO)).aberta).toBe(true);

    relogio.avancar(DOMINGO_0H.getTime() - SABADO_19H30.getTime());

    expect((await servico.obter(ana.id, LIGADO)).aberta).toBe(false);
  });

  it('responde LOJA_NAO_ENCONTRADA para tenantId sem loja', async () => {
    expect(
      await codigoDoErro(
        servico.obter(tenantIdDe('ffffffffffffffffffffffff'), LIGADO),
      ),
    ).toBe('LOJA_NAO_ENCONTRADA');
  });
});
