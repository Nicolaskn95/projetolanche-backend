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
  });

  describe('urlPublica', () => {
    it('é a base pública, uma barra e a chave (seção 10)', () => {
      expect(gravacao.urlPublica(`${PASTA}/primeiro.webp`)).toBe(
        `http://imagens.teste/bucket/${PASTA}/primeiro.webp`,
      );
    });
  });
});
