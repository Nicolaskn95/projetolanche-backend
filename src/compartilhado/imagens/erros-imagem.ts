import {
  CAMPO_ARQUIVO_IMAGEM,
  TAMANHO_MAXIMO_IMAGEM_BYTES,
} from '../../contratos';
import { fabricaErro } from '../erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../erros/erro-de-campo';

const BYTES_POR_MB = 1024 * 1024;

/** Requisição sem o arquivo no campo `arquivo` (seção 10, passo 3). */
export const arquivoAusente = fabricaErroDeCampo(
  'VALIDACAO',
  'Confira os campos informados.',
  CAMPO_ARQUIVO_IMAGEM,
  'Envie uma imagem JPEG, PNG ou WebP.',
);

export const formatoImagemInvalido = fabricaErro(
  'FORMATO_IMAGEM_INVALIDO',
  'Formato de imagem não aceito. Envie uma imagem JPEG, PNG ou WebP.',
);

export const imagemMuitoGrande = fabricaErro(
  'IMAGEM_MUITO_GRANDE',
  `A imagem deve ter no máximo ${TAMANHO_MAXIMO_IMAGEM_BYTES / BYTES_POR_MB} MB.`,
);
