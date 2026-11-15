import { ErroAplicacao } from '../../../../src/compartilhado/erros/erro-aplicacao';
import { GravacaoImagens } from '../../../../src/compartilhado/imagens/gravacao-imagens';
import { ArmazenamentoImagensMemoria } from '../../../apoio/armazenamento-imagens.memoria';
import { ProcessamentoImagensFalso } from '../../../apoio/processamento-imagens.falso';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
const PASTA = 'aaaaaaaaaaaaaaaaaaaaaaaa/logo';

describe('GravacaoImagens (RNF17)', () => {
  let processamento: ProcessamentoImagensFalso;
  let armazenamento: ArmazenamentoImagensMemoria;
  let gravacao: GravacaoImagens;
  let identificadores: string[];

  beforeEach(() => {
    processamento = new ProcessamentoImagensFalso();
    armazenamento = new ArmazenamentoImagensMemoria();
    identificadores = ['primeiro', 'segundo'];
    gravacao = new GravacaoImagens(
      processamento,
      armazenamento,
      'http://imagens.teste/bucket',
      () => identificadores.shift() ?? 'acabou',
    );
  });

  async function erroDe(promessa: Promise<unknown>): Promise<ErroAplicacao> {
    const erro: unknown = await promessa.catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return erro as ErroAplicacao;
  }

  describe('gravar', () => {
    it('grava o arquivo processado em WebP na pasta, com identificador aleatório, e devolve a chave', async () => {
      const chave = await gravacao.gravar({ buffer: PNG }, PASTA);

      expect(chave).toBe(`${PASTA}/primeiro.webp`);
      expect(processamento.recebidos).toEqual([PNG]);
      expect([...armazenamento.arquivos]).toEqual([
        [chave, Buffer.concat([Buffer.from('webp:'), PNG])],
      ]);
    });

    it('gera uma chave nova a cada envio', async () => {
      const primeira = await gravacao.gravar({ buffer: PNG }, PASTA);
      const segunda = await gravacao.gravar({ buffer: PNG }, PASTA);

      expect(segunda).not.toBe(primeira);
      expect(armazenamento.arquivos.size).toBe(2);
    });

    it('sem arquivo: VALIDACAO com o campo arquivo, sem gravar nada', async () => {
      const erro = await erroDe(gravacao.gravar(undefined, PASTA));

      expect(erro.codigo).toBe('VALIDACAO');
      expect(erro.message).not.toBe('');
      expect(erro.detalhes).toEqual([
        { campo: 'arquivo', mensagem: 'Envie uma imagem JPEG, PNG ou WebP.' },
      ]);
      expect(armazenamento.arquivos.size).toBe(0);
    });

    it('conteúdo que não é JPEG, PNG nem WebP: FORMATO_IMAGEM_INVALIDO, sem processar nem gravar', async () => {
      const erro = await erroDe(
        gravacao.gravar({ buffer: Buffer.from('GIF89a') }, PASTA),
      );

      expect(erro.codigo).toBe('FORMATO_IMAGEM_INVALIDO');
      expect(erro.message).toBe(
        'Formato de imagem não aceito. Envie uma imagem JPEG, PNG ou WebP.',
      );
      expect(processamento.recebidos).toEqual([]);
      expect(armazenamento.arquivos.size).toBe(0);
    });

    it('imagem com assinatura válida que não se deixa ler: FORMATO_IMAGEM_INVALIDO, sem gravar', async () => {
      processamento.falhar = true;

      const erro = await erroDe(gravacao.gravar({ buffer: PNG }, PASTA));

      expect(erro.codigo).toBe('FORMATO_IMAGEM_INVALIDO');
      expect(armazenamento.arquivos.size).toBe(0);
    });
  });

  describe('remover', () => {
    it('apaga o arquivo da chave', async () => {
      const chave = await gravacao.gravar({ buffer: PNG }, PASTA);
      const outra = await gravacao.gravar({ buffer: PNG }, PASTA);

      await gravacao.remover(chave);

      expect([...armazenamento.arquivos.keys()]).toEqual([outra]);
    });

    it('sem chave não há o que remover', async () => {
      const chave = await gravacao.gravar({ buffer: PNG }, PASTA);

      await gravacao.remover(null);

      expect([...armazenamento.arquivos.keys()]).toEqual([chave]);
      expect(armazenamento.removidas).toEqual([]);
    });
  });

  /** Dono de imagem em memória: guarda a chave e registra cada troca. */
  function donoEmMemoria(chaveInicial: string | null) {
    const dono = {
      chave: chaveInicial,
      trocas: [] as (string | null)[],
      falhar: false,
      imagem: {
        trocar: (chave: string | null) => {
          if (dono.falhar) return Promise.reject(new Error('dono inexistente'));
          dono.trocas.push(chave);
          const anterior = { guardada: dono.chave };
          dono.chave = chave;
          return Promise.resolve(anterior);
        },
        de: (anterior: { guardada: string | null }) => anterior.guardada,
      },
    };
    return dono;
  }

  describe('enviar', () => {
    it('grava em chave nova, troca a chave do dono e remove o arquivo anterior', async () => {
      const antiga = await gravacao.gravar({ buffer: PNG }, PASTA);
      const dono = donoEmMemoria(antiga);

      const resultado = await gravacao.enviar(
        { buffer: PNG },
        PASTA,
        dono.imagem,
      );

      const nova = `${PASTA}/segundo.webp`;
      expect(resultado).toEqual({
        anterior: { guardada: antiga },
        chave: nova,
      });
      expect(dono.trocas).toEqual([nova]);
      expect([...armazenamento.arquivos.keys()]).toEqual([nova]);
    });

    it('dono sem imagem: só grava a nova', async () => {
      const dono = donoEmMemoria(null);

      await gravacao.enviar({ buffer: PNG }, PASTA, dono.imagem);

      expect([...armazenamento.arquivos.keys()]).toEqual([
        `${PASTA}/primeiro.webp`,
      ]);
    });

    it('arquivo recusado não troca a chave do dono', async () => {
      const dono = donoEmMemoria(null);

      await erroDe(gravacao.enviar(undefined, PASTA, dono.imagem));

      expect(dono.trocas).toEqual([]);
    });

    it('se a troca falha, remove o arquivo novo e repassa o erro', async () => {
      const antiga = await gravacao.gravar({ buffer: PNG }, PASTA);
      const dono = donoEmMemoria(antiga);
      dono.falhar = true;

      await expect(
        gravacao.enviar({ buffer: PNG }, PASTA, dono.imagem),
      ).rejects.toThrow('dono inexistente');

      expect([...armazenamento.arquivos.keys()]).toEqual([antiga]);
    });
  });

  describe('retirar', () => {
    it('tira a chave do dono e remove o arquivo', async () => {
      const antiga = await gravacao.gravar({ buffer: PNG }, PASTA);
      const dono = donoEmMemoria(antiga);

      await gravacao.retirar(dono.imagem);

      expect(dono.trocas).toEqual([null]);
      expect(armazenamento.arquivos.size).toBe(0);
    });

    it('dono sem imagem: termina sem erro', async () => {
      const dono = donoEmMemoria(null);

      await expect(gravacao.retirar(dono.imagem)).resolves.toBeUndefined();
      expect(dono.trocas).toEqual([null]);
    });
  });

  describe('urlPublica', () => {
    it('é a base pública, uma barra e a chave (seção 10)', () => {
      expect(gravacao.urlPublica(`${PASTA}/primeiro.webp`)).toBe(
        `http://imagens.teste/bucket/${PASTA}/primeiro.webp`,
      );
    });

    it('sem chave, sem URL', () => {
      expect(gravacao.urlPublica(null)).toBeNull();
    });
  });
});
