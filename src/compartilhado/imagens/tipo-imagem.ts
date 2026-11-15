import type { TipoImagemAceito } from '../../contratos';

/** Bytes esperados a partir de uma posição do arquivo. */
type Trecho = readonly [posicao: number, esperado: Buffer];

/**
 * Assinaturas dos tipos aceitos (TIPOS_IMAGEM_ACEITOS). O WebP é um contêiner RIFF com a marca
 * WEBP no byte 8; outros RIFF (WAV, AVI) não passam.
 */
const ASSINATURAS: readonly {
  readonly tipo: TipoImagemAceito;
  readonly trechos: readonly Trecho[];
}[] = [
  { tipo: 'image/jpeg', trechos: [[0, Buffer.from([0xff, 0xd8, 0xff])]] },
  {
    tipo: 'image/png',
    trechos: [
      [0, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
    ],
  },
  {
    tipo: 'image/webp',
    trechos: [
      [0, Buffer.from('RIFF')],
      [8, Buffer.from('WEBP')],
    ],
  },
];

function temTrecho(conteudo: Buffer, [posicao, esperado]: Trecho): boolean {
  return conteudo.subarray(posicao, posicao + esperado.length).equals(esperado);
}

/**
 * Tipo da imagem pelo conteúdo, não pelo nome nem pelo cabeçalho enviado (ARQUITETURA.md, seção 10).
 * `null` quando não é JPEG, PNG nem WebP.
 */
export function tipoPeloConteudo(conteudo: Buffer): TipoImagemAceito | null {
  for (const { tipo, trechos } of ASSINATURAS) {
    if (trechos.every((trecho) => temTrecho(conteudo, trecho))) return tipo;
  }
  return null;
}
