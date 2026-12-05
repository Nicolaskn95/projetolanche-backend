import sharp from 'sharp';

import { ProcessamentoImagensSharp } from '../../../../src/compartilhado/imagens/processamento-imagens.sharp';

function imagem(
  largura: number,
  altura: number,
  formato: 'png' | 'jpeg' | 'webp',
): Promise<Buffer> {
  return sharp({
    create: {
      width: largura,
      height: altura,
      channels: 3,
      background: '#C2410C',
    },
  })
    .toFormat(formato)
    .toBuffer();
}

async function dimensoes(conteudo: Buffer) {
  const { format, width, height } = await sharp(conteudo).metadata();
  return { format, width, height };
}

describe('ProcessamentoImagensSharp (RNF17)', () => {
  const processamento = new ProcessamentoImagensSharp();

  it.each(['png', 'jpeg', 'webp'] as const)(
    'reduz %s mais largo que 800 px para WebP de 800 px, mantendo a proporção',
    async (formato) => {
      const webp = await processamento.converterParaWebp(
        await imagem(1600, 400, formato),
      );

      expect(await dimensoes(webp)).toEqual({
        format: 'webp',
        width: 800,
        height: 200,
      });
    },
  );

  it('com largura máxima própria (capa, 1600 px), reduz até ela e não amplia', async () => {
    const reduzida = await processamento.converterParaWebp(
      await imagem(2400, 600, 'png'),
      1600,
    );
    const menor = await processamento.converterParaWebp(
      await imagem(1000, 200, 'png'),
      1600,
    );

    expect((await dimensoes(reduzida)).width).toBe(1600);
    expect((await dimensoes(menor)).width).toBe(1000);
  });

  it('não amplia imagem menor que 800 px', async () => {
    const webp = await processamento.converterParaWebp(
      await imagem(300, 120, 'png'),
    );

    expect(await dimensoes(webp)).toEqual({
      format: 'webp',
      width: 300,
      height: 120,
    });
  });

  it('aplica a orientação da foto de celular antes de medir a largura', async () => {
    // Gravada com 400 x 1600 e EXIF 6 (girar 90°): exibida, tem 1600 de largura.
    const deitada = await sharp(await imagem(400, 1600, 'jpeg'))
      .withMetadata({ orientation: 6 })
      .toBuffer();

    const webp = await processamento.converterParaWebp(deitada);

    expect(await dimensoes(webp)).toEqual({
      format: 'webp',
      width: 800,
      height: 200,
    });
  });

  it('rejeita conteúdo que não se deixa ler como imagem', async () => {
    await expect(
      processamento.converterParaWebp(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      ),
    ).rejects.toThrow();
  });
});
