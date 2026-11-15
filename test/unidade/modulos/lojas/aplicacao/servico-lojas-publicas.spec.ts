import { lojaPublicaSchema } from '../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoLojasPublicas } from '../../../../../src/modulos/lojas/aplicacao/servico-lojas-publicas';
import { novaLoja } from '../../../../../src/modulos/lojas/dominio/loja';
import {
  gravacaoImagensEmMemoria,
  URL_IMAGENS_TESTE,
} from '../../../../apoio/gravacao-imagens.memoria';
import { RelogioFixo } from '../../../../apoio/relogio.fixo';
import { RepositorioLojasMemoria } from '../../../../apoio/repositorio-lojas.memoria';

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
      telefone: '11987654321',
    });
    await repositorio.substituirLogo(ana.id, `${ana.id}/logo/x.webp`);

    const loja = await servico.obter(ana.id);

    expect(lojaPublicaSchema.parse(loja)).toEqual(loja);
    expect(loja).toEqual({
      nome: 'Lanche ana',
      slug: 'ana',
      logoUrl: `${URL_IMAGENS_TESTE}/${ana.id}/logo/x.webp`,
      corPrincipal: '#123ABC',
      telefone: '11987654321',
      endereco: null,
      horarios: ana.horarios,
      aberta: false,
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

    expect((await servico.obter(ana.id)).aberta).toBe(true);

    relogio.avancar(DOMINGO_0H.getTime() - SABADO_19H30.getTime());

    expect((await servico.obter(ana.id)).aberta).toBe(false);
  });

  it('responde LOJA_NAO_ENCONTRADA para tenantId sem loja', async () => {
    expect(
      await codigoDoErro(servico.obter(tenantIdDe('ffffffffffffffffffffffff'))),
    ).toBe('LOJA_NAO_ENCONTRADA');
  });
});
