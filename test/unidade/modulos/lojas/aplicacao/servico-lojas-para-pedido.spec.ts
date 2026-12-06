import type { EnderecoLoja } from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoLojasParaPedido } from '../../../../../src/modulos/lojas/aplicacao/servico-lojas-para-pedido';
import { novaLoja } from '../../../../../src/modulos/lojas/dominio/loja';
import {
  CONEXAO_PIX_DE_TESTE,
  RepositorioLojasMemoria,
} from '../../../../apoio/repositorio-lojas.memoria';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';

const LIGADO = { ativo: true, provedor: 'mercado_pago' } as const;
const DESLIGADO = { ativo: false, provedor: 'mercado_pago' } as const;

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

describe('ServicoLojasParaPedido (porta LojasParaPedido; ARQUITETURA-BACKEND.md, seção 2.6)', () => {
  let repositorio: RepositorioLojasMemoria;
  let relogio: RelogioFixo;
  let servico: ServicoLojasParaPedido;

  beforeEach(() => {
    repositorio = new RepositorioLojasMemoria();
    relogio = new RelogioFixo(SABADO_19H30);
    servico = new ServicoLojasParaPedido(repositorio, relogio);
  });

  async function lojaAberta() {
    const loja = await repositorio.inserir(
      novaLoja({ nome: 'Lanche Ana', slug: 'ana' }),
    );
    await repositorio.atualizar(loja.id, {
      endereco: ENDERECO,
      horarios: {
        ...loja.horarios,
        sabado: [{ abertura: '18:00', fechamento: '23:00' }],
      },
      pedidoMinimo: 3000,
      tempoEstimadoEntregaMinutos: 40,
      tempoEstimadoRetiradaMinutos: 15,
    });
    return loja.id;
  }

  it('loja recebendo pedidos: o nome (descrição do PIX), sem indisponibilidade, com o pedido mínimo e os tempos (RF25)', async () => {
    const id = await lojaAberta();

    expect(await servico.obter(id)).toEqual({
      nome: 'Lanche Ana',
      slug: 'ana',
      indisponibilidade: null,
      pedidoMinimo: 3000,
      tempoEstimadoEntregaMinutos: 40,
      tempoEstimadoRetiradaMinutos: 15,
      prazoAceiteMinutos: 15,
    });
  });

  it('RF24: pausada, na chamada seguinte à pausa', async () => {
    const id = await lojaAberta();
    await repositorio.atualizar(id, { pausada: true });

    expect((await servico.obter(id)).indisponibilidade).toBe(
      'A loja pausou o recebimento de pedidos.',
    );
  });

  it('RF20: fora do horário, com a próxima abertura pelo relógio', async () => {
    const id = await lojaAberta();
    relogio.avancar(4 * 60 * 60 * 1000);

    expect((await servico.obter(id)).indisponibilidade).toBe(
      'A loja está fechada agora. Abre sábado às 18:00.',
    );
  });

  it('E2-9: loja sem endereço', async () => {
    const loja = await repositorio.inserir(
      novaLoja({ nome: 'Lanche Beto', slug: 'beto' }),
    );

    expect((await servico.obter(loja.id)).indisponibilidade).toBe(
      'A loja ainda não está recebendo pedidos.',
    );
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
    const id = await lojaAberta();
    repositorio.conectarPix(id, conexao);

    expect(await servico.pixDisponivel(id, LIGADO)).toBe(esperado);
  });

  it('E6-11 (a): com o PIX da plataforma desligado, a loja conectada não oferece PIX', async () => {
    const id = await lojaAberta();
    repositorio.conectarPix(id, CONEXAO_PIX_DE_TESTE);

    expect(await servico.pixDisponivel(id, DESLIGADO)).toBe(false);
    expect(await servico.pixDisponivel(id, LIGADO)).toBe(true);
  });

  it('loja que não existe mais: LOJA_NAO_ENCONTRADA', async () => {
    const erro: unknown = await servico
      .obter(tenantIdDe('ffffffffffffffffffffffff'))
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect((erro as ErroAplicacao).codigo).toBe('LOJA_NAO_ENCONTRADA');
  });
});
