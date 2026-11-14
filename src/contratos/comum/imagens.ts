/**
 * Regras de envio de imagens (RNF17), usadas pelo logo da loja e pela foto do produto.
 *
 * Fluxo: o navegador converte para WebP e reduz para no máximo 800 px de largura antes de enviar;
 * o back-end recusa o que estiver fora destas regras e reprocessa tudo o que aceitar
 * (WebP, no máximo 800 px de largura) antes de gravar no armazenamento.
 */

/** Nome do campo do arquivo no `multipart/form-data`. */
export const CAMPO_ARQUIVO_IMAGEM = 'arquivo';

/** Tipos aceitos no arquivo original. Outros formatos: `FORMATO_IMAGEM_INVALIDO`. */
export const TIPOS_IMAGEM_ACEITOS = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipoImagemAceito = (typeof TIPOS_IMAGEM_ACEITOS)[number];

/** Tamanho máximo do arquivo original: 10 MB. Acima disso: `IMAGEM_MUITO_GRANDE`. */
export const TAMANHO_MAXIMO_IMAGEM_BYTES = 10_485_760;

/** Largura máxima da imagem gravada, em pixels. */
export const LARGURA_MAXIMA_IMAGEM_PX = 800;
