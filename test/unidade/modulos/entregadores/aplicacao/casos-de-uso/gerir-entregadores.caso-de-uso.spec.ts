import {
  entregadorSchema,
  listaEntregadoresSchema,
} from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirEntregadores } from '../../../../../../src/modulos/entregadores/aplicacao/casos-de-uso/gerir-entregadores.caso-de-uso';
import { RepositorioEntregadoresMemoria } from '../../../../../apoio/repositorio-entregadores.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';
const JOAO = { nome: 'João', whatsapp: '11987654321' };

async function codigoDe(promessa: Promise<unknown>): Promise<string> {
  const erro: unknown = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return (erro as ErroAplicacao).codigo;
}

describe('GerirEntregadores (entregadores do painel, RF28)', () => {
  let gerir: GerirEntregadores;

  beforeEach(() => {
    gerir = new GerirEntregadores(new RepositorioEntregadoresMemoria());
  });

  it('cria o entregador ativo, no formato do contrato', async () => {
    const criado = await gerir.criar(ANA, JOAO);

    expect(entregadorSchema.parse(criado)).toEqual(criado);
    expect(criado).toEqual({ id: criado.id, ...JOAO, ativo: true });
  });

  it('lista só os entregadores da loja, ativos e inativos, na ordem de cadastro', async () => {
    const a = await gerir.criar(ANA, JOAO);
    const b = await gerir.criar(ANA, { ...JOAO, nome: 'Zé' });
    await gerir.criar(BETO, { ...JOAO, nome: 'Outro' });
    const bInativo = await gerir.alterarAtivo(ANA, b.id, false);

    const lista = await gerir.listar(ANA);

    expect(listaEntregadoresSchema.parse(lista)).toEqual({
      entregadores: [a, bInativo],
    });
  });

  it('desativa e reativa; repetir o mesmo valor não é erro', async () => {
    const { id } = await gerir.criar(ANA, JOAO);

    expect((await gerir.alterarAtivo(ANA, id, false)).ativo).toBe(false);
    expect((await gerir.alterarAtivo(ANA, id, false)).ativo).toBe(false);
    expect((await gerir.alterarAtivo(ANA, id, true)).ativo).toBe(true);
    expect((await gerir.alterarAtivo(ANA, id, true)).ativo).toBe(true);
  });

  it('alterar entregador de outra loja ou inexistente: ENTREGADOR_NAO_ENCONTRADO, sem mudar nada (RNF14)', async () => {
    const deAna = await gerir.criar(ANA, JOAO);

    for (const id of [deAna.id, INEXISTENTE]) {
      expect(await codigoDe(gerir.alterarAtivo(BETO, id, false))).toBe(
        'ENTREGADOR_NAO_ENCONTRADO',
      );
    }
    expect(await gerir.listar(ANA)).toEqual({ entregadores: [deAna] });
  });

  describe('listarDaLoja (porta EntregadoresParaPedido, B37)', () => {
    it('só id, nome e ativo, de todos os entregadores da loja na ordem de cadastro (RNF14)', async () => {
      const a = await gerir.criar(ANA, JOAO);
      const b = await gerir.criar(ANA, { ...JOAO, nome: 'Zé' });
      await gerir.criar(BETO, { ...JOAO, nome: 'Outro' });
      await gerir.alterarAtivo(ANA, b.id, false);

      expect(await gerir.listarDaLoja(ANA)).toStrictEqual([
        { id: a.id, nome: 'João', ativo: true },
        { id: b.id, nome: 'Zé', ativo: false },
      ]);
    });
  });

  describe('obter (porta EntregadoresParaPedido)', () => {
    it('ativo: id, nome e whatsapp', async () => {
      const { id } = await gerir.criar(ANA, JOAO);

      expect(await gerir.obter(ANA, id)).toStrictEqual({ id, ...JOAO });
    });

    it('desativado: inativo', async () => {
      const { id } = await gerir.criar(ANA, JOAO);
      await gerir.alterarAtivo(ANA, id, false);

      expect(await gerir.obter(ANA, id)).toBe('inativo');
    });

    it('inexistente ou de outra loja: nao_encontrado', async () => {
      const { id } = await gerir.criar(ANA, JOAO);

      expect(await gerir.obter(BETO, id)).toBe('nao_encontrado');
      expect(await gerir.obter(ANA, INEXISTENTE)).toBe('nao_encontrado');
    });
  });
});
