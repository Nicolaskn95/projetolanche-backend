import {
  listaZonasEntregaSchema,
  zonaEntregaSchema,
} from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirZonasEntrega } from '../../../../../../src/modulos/entregas/aplicacao/casos-de-uso/gerir-zonas-entrega.caso-de-uso';
import { RepositorioZonasEntregaMemoria } from '../../../../../apoio/repositorio-zonas-entrega.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';

const SAO_JOSE = { cidade: 'Santos', bairro: 'São José', taxa: 500 };

async function codigoDe(promessa: Promise<unknown>): Promise<string> {
  const erro: unknown = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return (erro as ErroAplicacao).codigo;
}

describe('GerirZonasEntrega (zonas de entrega do painel, RF11)', () => {
  let repositorio: RepositorioZonasEntregaMemoria;
  let gerir: GerirZonasEntrega;

  beforeEach(() => {
    repositorio = new RepositorioZonasEntregaMemoria();
    gerir = new GerirZonasEntrega(repositorio);
  });

  it('cria a zona, guardando cidade e bairro como vieram, no formato do contrato', async () => {
    const criada = await gerir.criar(ANA, SAO_JOSE);

    expect(zonaEntregaSchema.parse(criada)).toEqual(criada);
    expect(criada).toEqual({ id: criada.id, ...SAO_JOSE });
  });

  it('lista só as zonas da loja, por cidade e bairro normalizados', async () => {
    const b = await gerir.criar(ANA, { ...SAO_JOSE, bairro: 'Boqueirão' });
    const a = await gerir.criar(ANA, { cidade: 'Águas', bairro: 'Z', taxa: 0 });
    const c = await gerir.criar(ANA, SAO_JOSE);
    await gerir.criar(BETO, { cidade: 'Aaa', bairro: 'Aaa', taxa: 1 });

    const lista = await gerir.listar(ANA);

    expect(listaZonasEntregaSchema.parse(lista)).toEqual({ zonas: [a, b, c] });
  });

  it('substitui cidade, bairro e taxa da zona', async () => {
    const criada = await gerir.criar(ANA, SAO_JOSE);

    expect(
      await gerir.atualizar(ANA, criada.id, { ...SAO_JOSE, taxa: 0 }),
    ).toEqual({ ...criada, taxa: 0 });
    expect(await gerir.listar(ANA)).toEqual({
      zonas: [{ ...criada, taxa: 0 }],
    });
  });

  it('exclui a zona', async () => {
    const criada = await gerir.criar(ANA, SAO_JOSE);

    await gerir.excluir(ANA, criada.id);

    expect(await gerir.listar(ANA)).toEqual({ zonas: [] });
  });

  describe('zona inexistente ou de outra loja (RNF14): ZONA_ENTREGA_NAO_ENCONTRADA', () => {
    it.each([
      ['de outra loja', BETO],
      ['inexistente', ANA],
    ])('%s, ao atualizar e ao excluir, sem mudar nada', async (_caso, dono) => {
      const zona = await gerir.criar(dono, SAO_JOSE);
      const zonaId = dono === ANA ? INEXISTENTE : zona.id;

      expect(await codigoDe(gerir.atualizar(ANA, zonaId, SAO_JOSE))).toBe(
        'ZONA_ENTREGA_NAO_ENCONTRADA',
      );
      expect(await codigoDe(gerir.excluir(ANA, zonaId))).toBe(
        'ZONA_ENTREGA_NAO_ENCONTRADA',
      );
      expect(await gerir.listar(dono)).toEqual({ zonas: [zona] });
    });
  });

  describe('buscarPorLugar (porta ZonasEntrega)', () => {
    it('acha a zona pela cidade e pelo bairro normalizados', async () => {
      const criada = await gerir.criar(ANA, SAO_JOSE);

      expect(
        await gerir.buscarPorLugar(ANA, ' SANTOS ', ' sao  jose '),
      ).toEqual(criada);
    });

    it('bairro não cadastrado, ou só em outra loja, é fora da área: null', async () => {
      await gerir.criar(BETO, SAO_JOSE);

      expect(await gerir.buscarPorLugar(ANA, 'Santos', 'São José')).toBeNull();
    });
  });
});
