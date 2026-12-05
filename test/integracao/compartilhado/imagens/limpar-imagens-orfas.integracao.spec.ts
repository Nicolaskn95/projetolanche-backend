import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';

import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';
import { ARMAZENAMENTO_IMAGENS } from '../../../../src/compartilhado/imagens/armazenamento-imagens.porta';
import type { ArmazenamentoImagens } from '../../../../src/compartilhado/imagens/armazenamento-imagens.porta';
import { ArmazenamentoImagensS3 } from '../../../../src/compartilhado/imagens/armazenamento-imagens.s3';
import { executarComandoLimparImagensOrfas } from '../../../../src/compartilhado/imagens/comando-limpar-imagens-orfas';
import { ImagensModule } from '../../../../src/compartilhado/imagens/imagens.module';
import { LimparImagensOrfas } from '../../../../src/compartilhado/imagens/limpar-imagens-orfas';
import {
  REFERENCIAS_IMAGENS_LOJAS,
  REFERENCIAS_IMAGENS_PRODUTOS,
  type ReferenciasImagens,
} from '../../../../src/compartilhado/imagens/referencias-imagens.porta';
import { CardapioModule } from '../../../../src/modulos/cardapio/cardapio.module';
import {
  MODELO_PRODUTOS,
  type DocumentoProduto,
} from '../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import { novaLoja } from '../../../../src/modulos/lojas/dominio/loja';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { LojasModule } from '../../../../src/modulos/lojas/lojas.module';
import { CriptografiaModule } from '../../../../src/compartilhado/criptografia/criptografia.module';
import { RelogioFixo } from '../../../apoio/relogio.fixo';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../apoio/modulo-banco-teste';

const UM_DIA_E_UM_POUCO_MS = 25 * 60 * 60 * 1000;

describe('LimparImagensOrfas (MinIO e MongoDB de teste; RNF17)', () => {
  let modulo: TestingModule;
  let armazenamento: ArmazenamentoImagens;
  let lojas: Model<DocumentoLoja>;
  let produtos: Model<DocumentoProduto>;
  const tenantA = new Types.ObjectId().toString();
  const tenantB = new Types.ObjectId().toString();
  const chaves = {
    logo: `${tenantA}/logo/em-uso.webp`,
    capa: `${tenantA}/capa/em-uso.webp`,
    foto: `${tenantA}/produtos/em-uso.webp`,
    orfa: `${tenantA}/produtos/orfa.webp`,
    deB: `${tenantB}/logo/de-b.webp`,
  };

  /** O bucket local é compartilhado: a limpeza só enxerga os arquivos destes dois tenants. */
  function soDestesTenants(): ArmazenamentoImagens {
    return {
      gravar: (chave, conteudo) => armazenamento.gravar(chave, conteudo),
      remover: (chave) => armazenamento.remover(chave),
      listar: async () =>
        (await armazenamento.listar()).filter(
          ({ chave }) =>
            chave.startsWith(`${tenantA}/`) || chave.startsWith(`${tenantB}/`),
        ),
    };
  }
  function limpeza(avancarMs: number): LimparImagensOrfas {
    const relogio = new RelogioFixo(new Date(Date.now() + avancarMs));
    return new LimparImagensOrfas({
      armazenamento: soDestesTenants(),
      referenciasLojas: modulo.get<ReferenciasImagens>(
        REFERENCIAS_IMAGENS_LOJAS,
        { strict: false },
      ),
      referenciasProdutos: modulo.get<ReferenciasImagens>(
        REFERENCIAS_IMAGENS_PRODUTOS,
        { strict: false },
      ),
      relogio,
    });
  }
  async function existentes(): Promise<string[]> {
    return (await soDestesTenants().listar()).map(({ chave }) => chave).sort();
  }

  beforeAll(async () => {
    modulo = await compilarComBanco(
      CriptografiaModule,
      ImagensModule,
      LojasModule,
      CardapioModule,
    );
    armazenamento = modulo.get(ARMAZENAMENTO_IMAGENS, { strict: false });
    lojas = modulo.get(getModelToken(MODELO_LOJAS), { strict: false });
    produtos = modulo.get(getModelToken(MODELO_PRODUTOS), { strict: false });
  });
  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_LOJAS, MODELO_PRODUTOS);
    await lojas.collection.insertOne({
      ...novaLoja({ nome: 'a', slug: 'loja-a-orfas' }),
      _id: new Types.ObjectId(tenantA),
      logoChave: chaves.logo,
      capaChave: chaves.capa,
    });
    await produtos.collection.insertOne({
      tenantId: new Types.ObjectId(tenantA),
      categoriaId: 'c',
      nome: 'p',
      fotoChave: chaves.foto,
    });
    for (const chave of Object.values(chaves)) {
      await armazenamento.gravar(chave, Buffer.from('x'));
    }
  });
  afterAll(async () => {
    for (const chave of Object.values(chaves)) {
      await armazenamento.remover(chave);
    }
    await modulo.close();
  });

  it('sem executar, nada é removido e a saída conta as lojas', async () => {
    const saida: string[] = [];

    const codigo = await executarComandoLimparImagensOrfas(
      [],
      limpeza(UM_DIA_E_UM_POUCO_MS),
      (t) => saida.push(t),
    );

    expect(codigo).toBe(0);
    expect(await existentes()).toHaveLength(5);
    expect(saida).toEqual([
      `${tenantA}: 1 imagem(ns) órfã(s)`,
      `${tenantB}: 1 imagem(ns) órfã(s)`,
      '2 de 2 loja(s) com imagens órfãs; nada removido (use --executar para remover)',
    ]);
    expect(saida.join()).not.toContain('.webp');
  });

  it('com executar, só os órfãos antigos saem; o referenciado fica, e a referência de A não protege o arquivo de B', async () => {
    await limpeza(UM_DIA_E_UM_POUCO_MS).executar(true);

    expect(await existentes()).toEqual(
      [chaves.logo, chaves.capa, chaves.foto].sort(),
    );
  });

  it('arquivo recente não é removido', async () => {
    const resultado = await limpeza(0).executar(true);

    expect(resultado.removidas).toBe(0);
    expect(await existentes()).toHaveLength(5);
  });

  it('bucket fora do ar: código 1 e nada removido', async () => {
    const { armazenamento: configuracao } = lerConfiguracao(process.env);
    const fora = new ArmazenamentoImagensS3({
      ...configuracao,
      endpoint: 'http://127.0.0.1:1',
    });
    const caso = new LimparImagensOrfas({
      armazenamento: fora,
      referenciasLojas: modulo.get(REFERENCIAS_IMAGENS_LOJAS, {
        strict: false,
      }),
      referenciasProdutos: modulo.get(REFERENCIAS_IMAGENS_PRODUTOS, {
        strict: false,
      }),
      relogio: new RelogioFixo(new Date(Date.now() + UM_DIA_E_UM_POUCO_MS)),
    });

    const codigo = await executarComandoLimparImagensOrfas(
      ['--executar'],
      caso,
      () => undefined,
    );
    fora.onModuleDestroy();

    expect(codigo).toBe(1);
    expect(await existentes()).toHaveLength(5);
  });
});
