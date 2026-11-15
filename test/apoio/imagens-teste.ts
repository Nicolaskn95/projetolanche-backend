import sharp from 'sharp';

/** Imagem de cor única, com metade da largura de altura, no formato pedido. */
export function imagem(
  largura: number,
  formato: 'png' | 'jpeg' | 'webp' | 'gif' = 'png',
): Promise<Buffer> {
  return sharp({
    create: {
      width: largura,
      height: Math.round(largura / 2),
      channels: 3,
      background: '#1D4ED8',
    },
  })
    .toFormat(formato)
    .toBuffer();
}

/**
 * Foto de câmera de celular (aceite "RF08 (imagens)"): JPEG de 3000 x 2250 px, com grão de
 * sensor sobre um degradê, de cerca de 5 MB. O grão é pseudoaleatório com semente fixa, para o
 * tamanho não variar entre execuções.
 */
export function fotoDeCelular(): Promise<Buffer> {
  const largura = 3000;
  const altura = 2250;
  const pixels = Buffer.alloc(largura * altura * 3);
  let semente = 42;
  const grao = () => {
    semente = (semente * 1_103_515_245 + 12_345) % 2_147_483_648;
    return (semente / 2_147_483_648) * 60;
  };
  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      const i = (y * largura + x) * 3;
      pixels[i] = ((x * 255) / largura + grao()) & 255;
      pixels[i + 1] = ((y * 255) / altura + grao()) & 255;
      pixels[i + 2] = (128 + grao()) & 255;
    }
  }
  return sharp(pixels, { raw: { width: largura, height: altura, channels: 3 } })
    .jpeg({ quality: 95 })
    .toBuffer();
}

/** Baixa a URL pública de uma imagem (no MinIO, nos testes de integração). */
export async function baixar(url: string) {
  const resposta = await fetch(url);
  return {
    status: resposta.status,
    tipo: resposta.headers.get('content-type'),
    conteudo: Buffer.from(await resposta.arrayBuffer()),
  };
}
