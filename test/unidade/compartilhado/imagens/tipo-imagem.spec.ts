import { tipoPeloConteudo } from '../../../../src/compartilhado/imagens/tipo-imagem';

const bytes = (...valores: number[]) => Buffer.from(valores);
const texto = (conteudo: string) => Buffer.from(conteudo, 'latin1');

const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00);
const WEBP = texto('RIFF\x24\x00\x00\x00WEBPVP8 ');

describe('tipoPeloConteudo (RNF17: o tipo é conferido pelo conteúdo)', () => {
  it.each([
    ['JPEG', JPEG, 'image/jpeg'],
    ['PNG', PNG, 'image/png'],
    ['WebP', WEBP, 'image/webp'],
  ])('reconhece %s pela assinatura do arquivo', (_nome, conteudo, tipo) => {
    expect(tipoPeloConteudo(conteudo)).toBe(tipo);
  });

  it.each([
    ['GIF', texto('GIF89a\x01\x00\x01\x00')],
    ['SVG', texto('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['PDF', texto('%PDF-1.7\n')],
    ['WAV, que também é RIFF', texto('RIFF\x24\x00\x00\x00WAVEfmt ')],
    ['arquivo vazio', bytes()],
    ['JPEG cortado', bytes(0xff, 0xd8)],
    ['PNG sem o último byte da assinatura', PNG.subarray(0, 7)],
    [
      'PNG com um byte trocado no fim da assinatura',
      bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0b),
    ],
    ['WebP cortado antes de WEBP', WEBP.subarray(0, 11)],
  ])('recusa %s', (_nome, conteudo) => {
    expect(tipoPeloConteudo(conteudo)).toBeNull();
  });

  it('não se deixa enganar pela assinatura fora do início do arquivo', () => {
    expect(tipoPeloConteudo(Buffer.concat([bytes(0x00), JPEG]))).toBeNull();
  });
});
