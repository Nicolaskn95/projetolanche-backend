import { CatalogoProvedoresPixFixo } from '../../src/modulos/pagamentos/infraestrutura/saida/catalogo-provedores-pix.fixo';
import type { ProvedorPix } from '../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';

/** Catálogo com os adaptadores falsos que o teste monta, um por nome de provedor. */
export function catalogoCom(...provedores: ProvedorPix[]) {
  return new CatalogoProvedoresPixFixo(provedores);
}
