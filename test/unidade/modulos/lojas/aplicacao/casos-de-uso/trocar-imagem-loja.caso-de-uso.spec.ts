import { lojaPainelSchema } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ConfigurarLoja } from '../../../../../../src/modulos/lojas/aplicacao/casos-de-uso/configurar-loja.caso-de-uso';
import {
  TrocarCapa,
  TrocarLogo,
} from '../../../../../../src/modulos/lojas/aplicacao/casos-de-uso/trocar-imagem-loja.caso-de-uso';
import {
  novaLoja,
  type Loja,
} from '../../../../../../src/modulos/lojas/dominio/loja';
import { gravacaoImagensEmMemoria } from '../../../../../apoio/gravacao-imagens.memoria';
import { RepositorioLojasMemoria } from '../../../../../apoio/repositorio-lojas.memoria';

const PNG = {
  buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
};
const URL_BASE = 'http://imagens.teste/projetolanche';
const INEXISTENTE = tenantIdDe('ffffffffffffffffffffffff');
/** Token válido de loja que não existe mais: o front-end renova e vai para o login (seção 5.2). */
const NAO_AUTENTICADO = {
  codigo: 'NAO_AUTENTICADO',
  message: 'Entre de novo para continuar.',
};

describe('TrocarLogo (RF12, RNF17)', () => {
  let repositorio: RepositorioLojasMemoria;
  let imagens: ReturnType<typeof gravacaoImagensEmMemoria>;
  let trocar: TrocarLogo;
  let configurar: ConfigurarLoja;
  let ana: Loja;
  let outra: Loja;

  beforeEach(async () => {
    repositorio = new RepositorioLojasMemoria();
    imagens = gravacaoImagensEmMemoria();
    trocar = new TrocarLogo(repositorio, imagens.gravacao);
    configurar = new ConfigurarLoja(repositorio, imagens.gravacao);
    ana = await repositorio.inserir(
      novaLoja({ nome: 'Lanche da Ana', slug: 'lanche-da-ana' }),
    );
    outra = await repositorio.inserir(
      novaLoja({ nome: 'Outra Loja', slug: 'outra-loja' }),
    );
  });

  const chaves = () => [...imagens.armazenamento.arquivos.keys()];

  describe('enviar', () => {
    it('grava o WebP em <tenantId>/logo/<aleatório>.webp e devolve a loja inteira com a logoUrl', async () => {
      const loja = await trocar.enviar(ana.id, PNG);

      expect(chaves()).toEqual([`${ana.id}/logo/id1.webp`]);
      expect(lojaPainelSchema.parse(loja)).toEqual(loja);
      expect(loja).toEqual({
        ...(await configurar.obter(ana.id)),
        logoUrl: `${URL_BASE}/${ana.id}/logo/id1.webp`,
      });
      expect((await configurar.obter(outra.id)).logoUrl).toBeNull();
    });

    it('trocar o logo grava em chave nova e remove o arquivo anterior', async () => {
      await trocar.enviar(ana.id, PNG);
      await trocar.enviar(outra.id, PNG);

      const loja = await trocar.enviar(ana.id, PNG);

      expect(loja.logoUrl).toBe(`${URL_BASE}/${ana.id}/logo/id3.webp`);
      expect(chaves().sort()).toEqual(
        [`${ana.id}/logo/id3.webp`, `${outra.id}/logo/id2.webp`].sort(),
      );
    });

    it('arquivo recusado não muda o logo nem o armazenamento', async () => {
      await trocar.enviar(ana.id, PNG);

      const erro: unknown = await trocar
        .enviar(ana.id, { buffer: Buffer.from('GIF89a') })
        .catch((e: unknown) => e);

      expect(erro).toMatchObject({ codigo: 'FORMATO_IMAGEM_INVALIDO' });
      expect(chaves()).toEqual([`${ana.id}/logo/id1.webp`]);
      expect((await configurar.obter(ana.id)).logoUrl).toBe(
        `${URL_BASE}/${ana.id}/logo/id1.webp`,
      );
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais, sem deixar arquivo', async () => {
      await expect(trocar.enviar(INEXISTENTE, PNG)).rejects.toMatchObject(
        NAO_AUTENTICADO,
      );
      expect(chaves()).toEqual([]);
    });
  });

  describe('remover', () => {
    it('apaga o arquivo e deixa a loja sem logo, sem tocar na outra loja', async () => {
      await trocar.enviar(ana.id, PNG);
      await trocar.enviar(outra.id, PNG);

      await trocar.remover(ana.id);

      expect(chaves()).toEqual([`${outra.id}/logo/id2.webp`]);
      expect((await configurar.obter(ana.id)).logoUrl).toBeNull();
      expect((await configurar.obter(outra.id)).logoUrl).not.toBeNull();
    });

    it('não falha quando a loja não tem logo', async () => {
      await trocar.enviar(outra.id, PNG);

      await expect(trocar.remover(ana.id)).resolves.toBeUndefined();
      expect(chaves()).toEqual([`${outra.id}/logo/id1.webp`]);
    });

    it('responde NAO_AUTENTICADO quando a loja da sessão não existe mais', async () => {
      await expect(trocar.remover(INEXISTENTE)).rejects.toMatchObject(
        NAO_AUTENTICADO,
      );
    });
  });
});

describe('TrocarCapa (RF36, RNF17)', () => {
  let repositorio: RepositorioLojasMemoria;
  let imagens: ReturnType<typeof gravacaoImagensEmMemoria>;
  let capa: TrocarCapa;
  let logo: TrocarLogo;
  let configurar: ConfigurarLoja;
  let ana: Loja;
  let outra: Loja;

  beforeEach(async () => {
    repositorio = new RepositorioLojasMemoria();
    imagens = gravacaoImagensEmMemoria();
    capa = new TrocarCapa(repositorio, imagens.gravacao);
    logo = new TrocarLogo(repositorio, imagens.gravacao);
    configurar = new ConfigurarLoja(repositorio, imagens.gravacao);
    ana = await repositorio.inserir(
      novaLoja({ nome: 'Lanche da Ana', slug: 'lanche-da-ana' }),
    );
    outra = await repositorio.inserir(
      novaLoja({ nome: 'Outra Loja', slug: 'outra-loja' }),
    );
  });

  const chaves = () => [...imagens.armazenamento.arquivos.keys()].sort();

  it('grava em <tenantId>/capa/, devolve a loja com a capaUrl e não mexe no logo nem na outra loja', async () => {
    await logo.enviar(ana.id, PNG);

    const loja = await capa.enviar(ana.id, PNG);

    expect(lojaPainelSchema.parse(loja)).toEqual(loja);
    expect(loja.capaUrl).toBe(`${URL_BASE}/${ana.id}/capa/id2.webp`);
    expect(loja.logoUrl).toBe(`${URL_BASE}/${ana.id}/logo/id1.webp`);
    expect((await configurar.obter(outra.id)).capaUrl).toBeNull();
  });

  it('reprocessa a capa com 1600 px de largura máxima e o logo com a largura padrão', async () => {
    await capa.enviar(ana.id, PNG);
    await logo.enviar(ana.id, PNG);

    expect(imagens.processamento.larguras).toEqual([1600, undefined]);
  });

  it('trocar a capa remove o arquivo anterior; remover apaga só a capa', async () => {
    await logo.enviar(ana.id, PNG);
    await capa.enviar(ana.id, PNG);
    await capa.enviar(ana.id, PNG);
    expect(chaves()).toEqual([
      `${ana.id}/capa/id3.webp`,
      `${ana.id}/logo/id1.webp`,
    ]);

    await capa.remover(ana.id);

    expect(chaves()).toEqual([`${ana.id}/logo/id1.webp`]);
    expect((await configurar.obter(ana.id)).capaUrl).toBeNull();
  });

  it('remover sem capa termina sem erro; arquivo recusado não muda nada; loja inexistente é NAO_AUTENTICADO', async () => {
    await expect(capa.remover(ana.id)).resolves.toBeUndefined();
    await expect(
      capa.enviar(ana.id, { buffer: Buffer.from('GIF89a') }),
    ).rejects.toMatchObject({ codigo: 'FORMATO_IMAGEM_INVALIDO' });
    await expect(capa.enviar(INEXISTENTE, PNG)).rejects.toMatchObject(
      NAO_AUTENTICADO,
    );
    expect(chaves()).toEqual([]);
  });
});
