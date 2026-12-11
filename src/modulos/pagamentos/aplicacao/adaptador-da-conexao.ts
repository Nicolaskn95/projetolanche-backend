import type { ProvedorPix as NomeProvedorPix } from '../../../contratos';
import { provedorPixIndisponivel } from '../dominio/erros-pagamentos';
import type { CatalogoProvedoresPix } from './portas/catalogo-provedores-pix.porta';
import {
  ProvedorIndisponivel,
  type ProvedorPix,
} from './portas/provedor-pix.porta';

/** O adaptador do provedor, ou PROVEDOR_PIX_INDISPONIVEL se ele não existe (seção 12.13, S5-1). */
export function adaptadorDaConexao(
  catalogo: CatalogoProvedoresPix,
  nome: NomeProvedorPix,
): ProvedorPix {
  try {
    return catalogo.obter(nome);
  } catch (erro) {
    if (erro instanceof ProvedorIndisponivel) throw provedorPixIndisponivel();
    throw erro;
  }
}
