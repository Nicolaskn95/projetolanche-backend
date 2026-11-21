import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_ZONAS_ENTREGA,
  type RepositorioZonasEntrega,
} from '../../../../../../src/modulos/entregas/aplicacao/portas/repositorio-zonas-entrega.porta';
import {
  ZONAS_ENTREGA,
  type ZonasEntrega,
} from '../../../../../../src/modulos/entregas/aplicacao/portas/zonas-entrega.porta';
import { normalizarLugar } from '../../../../../../src/modulos/entregas/dominio/nome-lugar';
import { dadosZonaEntrega } from '../../../../../../src/modulos/entregas/dominio/zona-entrega';
import { EntregasModule } from '../../../../../../src/modulos/entregas/entregas.module';
import {
  MODELO_ZONAS_ENTREGA,
  type DocumentoZonaEntrega,
} from '../../../../../../src/modulos/entregas/infraestrutura/saida/zonas-entrega.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INEXISTENTE = 'ffffffffffffffffffffffff';

const dados = (cidade: string, bairro: string, taxa = 500) =>
  dadosZonaEntrega({ cidade, bairro, taxa });

async function codigoDe(promessa: Promise<unknown>): Promise<string> {
  const erro: unknown = await promessa.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(erro).toBeInstanceOf(ErroAplicacao);
  return (erro as ErroAplicacao).codigo;
}

describe('RepositorioZonasEntregaMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioZonasEntrega;
  let modelo: Model<DocumentoZonaEntrega>;

  beforeAll(async () => {
    modulo = await compilarComBanco(EntregasModule);
    repositorio = modulo.get(REPOSITORIO_ZONAS_ENTREGA, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_ZONAS_ENTREGA), {
      strict: false,
    });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_ZONAS_ENTREGA);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava a zona com tenantId, lugar normalizado e datas e a lê de volta', async () => {
    const criada = await repositorio.inserir(ANA, dados('São Paulo', 'Belém'));

    expect(criada.id).toMatch(/^[0-9a-f]{24}$/);
    expect(criada).toEqual({
      id: criada.id,
      cidade: 'São Paulo',
      bairro: 'Belém',
      taxa: 500,
    });
    const gravada = await modelo.findById(criada.id).lean();
    expect(gravada).toMatchObject({
      cidadeNormalizada: 'sao paulo',
      bairroNormalizado: 'belem',
    });
    expect(gravada?.tenantId.toString()).toBe(ANA);
    expect(gravada?.criadoEm).toBeInstanceOf(Date);
    expect(gravada?.atualizadoEm).toBeInstanceOf(Date);
  });

  it('lista por cidade e depois por bairro normalizados', async () => {
    const santosZ = await repositorio.inserir(ANA, dados('Santos', 'Zona'));
    const aguas = await repositorio.inserir(ANA, dados('Águas', 'Zeta'));
    const santosB = await repositorio.inserir(
      ANA,
      dados('Santos', 'Boqueirão'),
    );
    const amparo = await repositorio.inserir(ANA, dados('amparo', 'Centro'));

    expect(await repositorio.listar(ANA)).toEqual([
      aguas,
      amparo,
      santosB,
      santosZ,
    ]);
  });

  it('lugar repetido na loja lança ZONA_ENTREGA_DUPLICADA, ao inserir e ao substituir', async () => {
    await repositorio.inserir(ANA, dados('Santos', 'São José'));
    const outra = await repositorio.inserir(ANA, dados('Santos', 'Centro'));

    expect(
      await codigoDe(repositorio.inserir(ANA, dados(' santos ', 'sao  jose'))),
    ).toBe('ZONA_ENTREGA_DUPLICADA');
    expect(
      await codigoDe(
        repositorio.substituir(ANA, outra.id, dados('Santos', 'SAO JOSE')),
      ),
    ).toBe('ZONA_ENTREGA_DUPLICADA');
    expect(await modelo.countDocuments()).toBe(2);
  });

  it('o mesmo lugar em outra loja não é duplicado', async () => {
    await repositorio.inserir(BETO, dados('Santos', 'São José'));

    await expect(
      repositorio.inserir(ANA, dados('Santos', 'São José')),
    ).resolves.toMatchObject({ bairro: 'São José' });
  });

  it('substitui cidade, bairro, taxa e lugar normalizado, inclusive mantendo o próprio nome', async () => {
    const criada = await repositorio.inserir(ANA, dados('Santos', 'Centro'));

    expect(
      await repositorio.substituir(
        ANA,
        criada.id,
        dados('Santos', 'centro', 0),
      ),
    ).toEqual({ ...criada, bairro: 'centro', taxa: 0 });
    const trocada = await repositorio.substituir(
      ANA,
      criada.id,
      dados('Guarujá', 'Pitangueiras', 900),
    );
    expect(trocada).toEqual({
      id: criada.id,
      cidade: 'Guarujá',
      bairro: 'Pitangueiras',
      taxa: 900,
    });
    expect(
      await repositorio.buscarPorLugar(
        ANA,
        normalizarLugar('guaruja', 'pitangueiras'),
      ),
    ).toEqual(trocada);
    expect(
      await repositorio.substituir(ANA, INEXISTENTE, dados('A', 'B')),
    ).toBeNull();
  });

  it('exclui a zona e a devolve; null se ela não existe', async () => {
    const criada = await repositorio.inserir(ANA, dados('Santos', 'Centro'));

    expect(await repositorio.excluir(ANA, criada.id)).toEqual(criada);
    expect(await repositorio.excluir(ANA, criada.id)).toBeNull();
    expect(await modelo.countDocuments()).toBe(0);
  });

  it('busca a zona pelo lugar normalizado; null fora da área', async () => {
    const criada = await repositorio.inserir(ANA, dados('Santos', 'São José'));

    expect(
      await repositorio.buscarPorLugar(
        ANA,
        normalizarLugar('SANTOS', ' sao  jose '),
      ),
    ).toEqual(criada);
    expect(
      await repositorio.buscarPorLugar(
        ANA,
        normalizarLugar('Santos', 'Centro'),
      ),
    ).toBeNull();
  });

  it('a porta exportada ZONAS_ENTREGA normaliza por dentro', async () => {
    const zonas: ZonasEntrega = modulo.get(ZONAS_ENTREGA);
    const criada = await repositorio.inserir(ANA, dados('Santos', 'São José'));

    expect(await zonas.buscarPorLugar(ANA, 'santos', 'SÃO JOSÉ ')).toEqual(
      criada,
    );
  });

  describe('isolamento (RNF14): o tenantId de uma loja nunca toca as zonas de outra', () => {
    it('não lista nem busca', async () => {
      const deAna = await repositorio.inserir(ANA, dados('Santos', 'Centro'));
      await repositorio.inserir(BETO, dados('Santos', 'Gonzaga'));

      expect(await repositorio.listar(ANA)).toEqual([deAna]);
      expect(
        await repositorio.buscarPorLugar(
          ANA,
          normalizarLugar('Santos', 'Gonzaga'),
        ),
      ).toBeNull();
    });

    it('não altera: devolve null e deixa a zona como estava', async () => {
      const deBeto = await repositorio.inserir(
        BETO,
        dados('Santos', 'Gonzaga'),
      );

      expect(
        await repositorio.substituir(ANA, deBeto.id, dados('X', 'Y', 1)),
      ).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });

    it('não exclui', async () => {
      const deBeto = await repositorio.inserir(
        BETO,
        dados('Santos', 'Gonzaga'),
      );

      expect(await repositorio.excluir(ANA, deBeto.id)).toBeNull();
      expect(await repositorio.listar(BETO)).toEqual([deBeto]);
    });
  });
});
