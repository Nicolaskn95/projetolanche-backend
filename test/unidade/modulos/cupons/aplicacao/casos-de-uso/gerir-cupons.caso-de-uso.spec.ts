import {
  cupomSchema,
  listaCuponsSchema,
  type SalvarCupomEntrada,
} from '../../../../../../src/contratos';
import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirCupons } from '../../../../../../src/modulos/cupons/aplicacao/casos-de-uso/gerir-cupons.caso-de-uso';
import { RepositorioCuponsMemoria } from '../../../../../apoio/repositorio-cupons.memoria';
import { RepositorioUsosCupomMemoria } from '../../../../../apoio/repositorio-usos-cupom.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';
const BEMVINDO: SalvarCupomEntrada = {
  codigo: 'bemvindo',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: '2026-12-31',
  subtotalMinimo: 3000,
  limiteUsos: 10,
  umUsoPorCliente: true,
};

async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
  const erro: unknown = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return erro as ErroAplicacao;
}

describe('GerirCupons (cupons do painel, RF27 e seção 5.5)', () => {
  let gerir: GerirCupons;
  let usos: RepositorioUsosCupomMemoria;
  let unidade: UnidadeTrabalhoFalsa;

  beforeEach(() => {
    usos = new RepositorioUsosCupomMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    gerir = new GerirCupons(new RepositorioCuponsMemoria(), usos, unidade);
  });

  it('B40, seção 4.16: excluir o cupom remove, na mesma unidade de trabalho, só os usos dele', async () => {
    const { id } = await gerir.criar(ANA, BEMVINDO);
    const outro = await gerir.criar(ANA, { ...BEMVINDO, codigo: 'OUTRO' });
    const uso = {
      pedidoId: 'p1',
      clienteWhatsapp: '13999990000',
      umUsoPorCliente: true,
    };
    await usos.inserir(ANA, { ...uso, cupomId: id });
    await usos.inserir(ANA, { ...uso, pedidoId: 'p2', cupomId: outro.id });
    await usos.inserir(BETO, { ...uso, pedidoId: 'p3', cupomId: id });
    let dentroDaUnidade = false;
    const remover = usos.removerDoCupom.bind(usos);
    usos.removerDoCupom = (tenantId, cupomId) => {
      dentroDaUnidade = unidade.emAndamento;
      return remover(tenantId, cupomId);
    };

    await gerir.excluir(ANA, id);

    expect(dentroDaUnidade).toBe(true);
    expect(usos.usos.map((u) => u.pedidoId)).toEqual(['p2', 'p3']);
  });

  it('excluir cupom inexistente não remove uso algum', async () => {
    await usos.inserir(ANA, {
      cupomId: INEXISTENTE,
      pedidoId: 'p1',
      clienteWhatsapp: '13999990000',
      umUsoPorCliente: false,
    });

    await erroDe(gerir.excluir(ANA, INEXISTENTE));

    expect(usos.usos).toHaveLength(1);
  });

  it('cria o cupom ativo, com zero usos e o código em maiúsculas, no formato do contrato', async () => {
    const criado = await gerir.criar(ANA, BEMVINDO);

    expect(cupomSchema.parse(criado)).toEqual(criado);
    expect(criado).toEqual({
      id: criado.id,
      ...BEMVINDO,
      codigo: 'BEMVINDO',
      usosRealizados: 0,
      ativo: true,
    });
  });

  it('lista só os cupons da loja, ativos e inativos, na ordem de cadastro', async () => {
    const a = await gerir.criar(ANA, BEMVINDO);
    const b = await gerir.criar(ANA, { ...BEMVINDO, codigo: 'outro' });
    await gerir.criar(BETO, BEMVINDO);
    const bInativo = await gerir.alterarAtivo(ANA, b.id, false);

    expect(listaCuponsSchema.parse(await gerir.listar(ANA))).toEqual({
      cupons: [a, bInativo],
    });
  });

  it('seção 5.5: "bemvindo" e "BEMVINDO" são o mesmo código; o segundo cadastro é CUPOM_CODIGO_DUPLICADO no campo codigo', async () => {
    await gerir.criar(ANA, BEMVINDO);

    const erro = await erroDe(
      gerir.criar(ANA, { ...BEMVINDO, codigo: 'BEMVINDO' }),
    );

    expect(erro.codigo).toBe('CUPOM_CODIGO_DUPLICADO');
    expect(erro.detalhes.map((d) => d.campo)).toEqual(['codigo']);
    expect((await gerir.listar(ANA)).cupons).toHaveLength(1);
  });

  it('RNF14: o mesmo código pode existir em duas lojas', async () => {
    await gerir.criar(ANA, BEMVINDO);

    expect((await gerir.criar(BETO, BEMVINDO)).codigo).toBe('BEMVINDO');
  });

  it('edita os campos sem mudar ativo nem o código normalizado trocado de caixa; manter o próprio código é aceito', async () => {
    const { id } = await gerir.criar(ANA, BEMVINDO);
    await gerir.alterarAtivo(ANA, id, false);

    const editado = await gerir.editar(ANA, id, {
      ...BEMVINDO,
      codigo: 'bemvindo',
      desconto: { tipo: 'valor_fixo', valor: 700 },
      limiteUsos: null,
    });

    expect(editado).toEqual({
      id,
      ...BEMVINDO,
      codigo: 'BEMVINDO',
      desconto: { tipo: 'valor_fixo', valor: 700 },
      limiteUsos: null,
      usosRealizados: 0,
      ativo: false,
    });
  });

  it('editar para o código de outro cupom da loja: CUPOM_CODIGO_DUPLICADO, sem mudar nada', async () => {
    await gerir.criar(ANA, BEMVINDO);
    const outro = await gerir.criar(ANA, { ...BEMVINDO, codigo: 'OUTRO' });

    const erro = await erroDe(gerir.editar(ANA, outro.id, BEMVINDO));

    expect(erro.codigo).toBe('CUPOM_CODIGO_DUPLICADO');
    expect((await gerir.listar(ANA)).cupons[1]).toEqual(outro);
  });

  it('ativa e desativa; repetir o mesmo valor não é erro', async () => {
    const { id } = await gerir.criar(ANA, BEMVINDO);

    for (const ativo of [false, false, true, true]) {
      expect((await gerir.alterarAtivo(ANA, id, ativo)).ativo).toBe(ativo);
    }
  });

  it('exclui o cupom e ele some da lista', async () => {
    const { id } = await gerir.criar(ANA, BEMVINDO);

    await gerir.excluir(ANA, id);

    expect(await gerir.listar(ANA)).toEqual({ cupons: [] });
  });

  it('RNF14: editar, ativar e excluir cupom de outra loja ou inexistente: CUPOM_NAO_ENCONTRADO, sem mudar nada', async () => {
    const deAna = await gerir.criar(ANA, BEMVINDO);

    for (const id of [deAna.id, INEXISTENTE]) {
      for (const acao of [
        gerir.editar(BETO, id, BEMVINDO),
        gerir.alterarAtivo(BETO, id, false),
        gerir.excluir(BETO, id),
      ]) {
        expect((await erroDe(acao)).codigo).toBe('CUPOM_NAO_ENCONTRADO');
      }
    }
    expect(await gerir.listar(ANA)).toEqual({ cupons: [deAna] });
  });
});
