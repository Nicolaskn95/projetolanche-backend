import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_CUPONS,
  type RepositorioCupons,
} from '../../../../../../src/modulos/cupons/aplicacao/portas/repositorio-cupons.porta';
import type { DadosCupom } from '../../../../../../src/modulos/cupons/dominio/cupom';
import { CuponsModule } from '../../../../../../src/modulos/cupons/cupons.module';
import {
  MODELO_CUPONS,
  type DocumentoCupom,
} from '../../../../../../src/modulos/cupons/infraestrutura/saida/cupons.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';
const BEMVINDO: DadosCupom = {
  codigo: 'BEMVINDO',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: '2026-12-31',
  subtotalMinimo: 3000,
  limiteUsos: 10,
  umUsoPorCliente: true,
};

async function codigoDoErro(promessa: Promise<unknown>): Promise<string> {
  const erro: unknown = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return (erro as ErroAplicacao).codigo;
}

describe('RepositorioCuponsMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioCupons;
  let modelo: Model<DocumentoCupom>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CuponsModule);
    repositorio = modulo.get(REPOSITORIO_CUPONS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_CUPONS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_CUPONS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava o cupom ativo, com zero usos, tipo e valor no nível do documento, e o lê de volta', async () => {
    const criado = await repositorio.inserir(ANA, BEMVINDO);

    expect(criado).toEqual({
      id: criado.id,
      ...BEMVINDO,
      usosRealizados: 0,
      ativo: true,
    });
    const gravado = await modelo.findById(criado.id).lean();
    expect(gravado).toMatchObject({
      codigo: 'BEMVINDO',
      tipo: 'valor_fixo',
      valor: 500,
      validoAte: '2026-12-31',
      criadoEm: expect.any(Date) as Date,
    });
    expect(gravado?.tenantId.toString()).toBe(ANA);
  });

  it('E5-1: grava e lê o cupom percentual, e outra loja não o vê (RNF14)', async () => {
    const criado = await repositorio.inserir(ANA, {
      ...BEMVINDO,
      desconto: { tipo: 'percentual', valor: 15 },
    });

    expect(criado.desconto).toEqual({ tipo: 'percentual', valor: 15 });
    expect(await modelo.findById(criado.id).lean()).toMatchObject({
      tipo: 'percentual',
      valor: 15,
    });
    expect(await repositorio.buscarPorCodigo(BETO, 'BEMVINDO')).toBeNull();
  });

  it('guarda null em validade e limite', async () => {
    const criado = await repositorio.inserir(ANA, {
      ...BEMVINDO,
      validoAte: null,
      limiteUsos: null,
    });

    expect(criado).toMatchObject({ validoAte: null, limiteUsos: null });
  });

  it('lista só os da loja, ativos e inativos, na ordem de cadastro', async () => {
    const primeiro = await repositorio.inserir(ANA, {
      ...BEMVINDO,
      codigo: 'ZZZ',
    });
    await repositorio.inserir(BETO, BEMVINDO);
    const segundo = await repositorio.inserir(ANA, {
      ...BEMVINDO,
      codigo: 'AAA',
    });
    const inativo = await repositorio.alterarAtivo(ANA, primeiro.id, false);

    expect(await repositorio.listar(ANA)).toEqual([inativo, segundo]);
  });

  it('RNF14: busca pelo código só na loja pedida', async () => {
    const deAna = await repositorio.inserir(ANA, BEMVINDO);

    expect(await repositorio.buscarPorCodigo(ANA, 'BEMVINDO')).toEqual(deAna);
    expect(await repositorio.buscarPorCodigo(BETO, 'BEMVINDO')).toBeNull();
    expect(await repositorio.buscarPorCodigo(ANA, 'OUTRO')).toBeNull();
  });

  it('seção 5.5: código repetido na loja é CUPOM_CODIGO_DUPLICADO; em outra loja é aceito', async () => {
    await repositorio.inserir(ANA, BEMVINDO);

    expect(await codigoDoErro(repositorio.inserir(ANA, BEMVINDO))).toBe(
      'CUPOM_CODIGO_DUPLICADO',
    );
    expect((await repositorio.inserir(BETO, BEMVINDO)).codigo).toBe('BEMVINDO');
    expect(await repositorio.listar(ANA)).toHaveLength(1);
  });

  it('atualizar troca os campos, mantém ativo e usos e aceita o próprio código', async () => {
    const { id } = await repositorio.inserir(ANA, BEMVINDO);
    await repositorio.alterarAtivo(ANA, id, false);
    await modelo.updateOne({ _id: id }, { usosRealizados: 3 });
    const novos = {
      ...BEMVINDO,
      desconto: { tipo: 'valor_fixo' as const, valor: 900 },
      limiteUsos: null,
    };

    const primeira = await repositorio.atualizar(ANA, id, novos);
    const repetida = await repositorio.atualizar(ANA, id, novos);

    expect(primeira).toEqual({ id, ...novos, usosRealizados: 3, ativo: false });
    expect(repetida).toEqual(primeira);
  });

  it('atualizar para o código de outro cupom da loja: CUPOM_CODIGO_DUPLICADO, sem mudar nada', async () => {
    await repositorio.inserir(ANA, BEMVINDO);
    const outro = await repositorio.inserir(ANA, {
      ...BEMVINDO,
      codigo: 'OUTRO',
    });

    expect(
      await codigoDoErro(repositorio.atualizar(ANA, outro.id, BEMVINDO)),
    ).toBe('CUPOM_CODIGO_DUPLICADO');
    expect(
      (await repositorio.listar(ANA)).find((c) => c.id === outro.id) ?? null,
    ).toEqual(outro);
  });

  it('alterarAtivo repetido dá o mesmo resultado', async () => {
    const { id } = await repositorio.inserir(ANA, BEMVINDO);

    const primeira = await repositorio.alterarAtivo(ANA, id, false);
    const repetida = await repositorio.alterarAtivo(ANA, id, false);

    expect(primeira).toMatchObject({ id, ativo: false });
    expect(repetida).toEqual(primeira);
  });

  it('exclui e devolve o cupom; excluir de novo devolve null', async () => {
    const criado = await repositorio.inserir(ANA, BEMVINDO);

    expect(await repositorio.excluir(ANA, criado.id)).toEqual(criado);
    expect(await repositorio.excluir(ANA, criado.id)).toBeNull();
    expect(await repositorio.listar(ANA)).toEqual([]);
  });

  describe('somarUso e descontarUso (seção 11.29)', () => {
    it('soma só no cupom ativo e abaixo do limite; sem limite soma sempre', async () => {
      const limitado = await repositorio.inserir(ANA, {
        ...BEMVINDO,
        limiteUsos: 2,
      });
      const livre = await repositorio.inserir(ANA, {
        ...BEMVINDO,
        codigo: 'LIVRE',
        limiteUsos: null,
      });

      const somas = [];
      for (let i = 0; i < 3; i += 1) {
        somas.push(await repositorio.somarUso(ANA, limitado.id));
      }
      await modelo.updateOne({ _id: livre.id }, { usosRealizados: 500 });

      expect(somas).toEqual([true, true, false]);
      expect((await repositorio.buscar(ANA, limitado.id))?.usosRealizados).toBe(
        2,
      );
      expect(await repositorio.somarUso(ANA, livre.id)).toBe(true);
      expect((await repositorio.buscar(ANA, livre.id))?.usosRealizados).toBe(
        501,
      );
      await repositorio.alterarAtivo(ANA, livre.id, false);
      expect(await repositorio.somarUso(ANA, livre.id)).toBe(false);
    });

    it('desconta sem passar de zero; cupom inexistente não lança', async () => {
      const { id } = await repositorio.inserir(ANA, BEMVINDO);
      await repositorio.somarUso(ANA, id);

      await repositorio.descontarUso(ANA, id);
      await repositorio.descontarUso(ANA, id);
      await repositorio.descontarUso(ANA, INEXISTENTE);

      expect((await repositorio.buscar(ANA, id))?.usosRealizados).toBe(0);
    });

    it('RNF14: com o tenantId de outra loja, não acha nem muda o cupom', async () => {
      const { id } = await repositorio.inserir(ANA, BEMVINDO);
      await repositorio.somarUso(ANA, id);

      expect(await repositorio.somarUso(BETO, id)).toBe(false);
      await repositorio.descontarUso(BETO, id);

      expect(await repositorio.buscar(BETO, id)).toBeNull();
      expect((await repositorio.buscar(ANA, id))?.usosRealizados).toBe(1);
    });
  });

  it('RNF14: cupom de outra loja nem inexistente é lido, alterado ou excluído', async () => {
    const deAna = await repositorio.inserir(ANA, BEMVINDO);

    expect(
      (await repositorio.listar(BETO)).find((c) => c.id === deAna.id) ?? null,
    ).toBeNull();
    expect(
      await repositorio.atualizar(BETO, deAna.id, {
        ...BEMVINDO,
        codigo: 'INVASOR',
      }),
    ).toBeNull();
    expect(await repositorio.alterarAtivo(BETO, deAna.id, false)).toBeNull();
    expect(await repositorio.excluir(BETO, deAna.id)).toBeNull();
    expect(await repositorio.atualizar(ANA, INEXISTENTE, BEMVINDO)).toBeNull();
    expect(await repositorio.listar(BETO)).toEqual([]);
    expect(
      (await repositorio.listar(ANA)).find((c) => c.id === deAna.id) ?? null,
    ).toEqual(deAna);
  });
});
