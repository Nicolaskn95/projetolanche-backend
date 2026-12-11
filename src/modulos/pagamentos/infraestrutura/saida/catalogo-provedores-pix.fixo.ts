import type { ProvedorPix as NomeProvedorPix } from '../../../../contratos';
import type { CatalogoProvedoresPix } from '../../aplicacao/portas/catalogo-provedores-pix.porta';
import {
  ProvedorIndisponivel,
  type ProvedorPix,
} from '../../aplicacao/portas/provedor-pix.porta';

/** Catálogo montado pelo módulo com os adaptadores que existem. */
export class CatalogoProvedoresPixFixo implements CatalogoProvedoresPix {
  private readonly adaptadores: ReadonlyMap<NomeProvedorPix, ProvedorPix>;

  constructor(adaptadores: readonly ProvedorPix[]) {
    this.adaptadores = new Map(
      adaptadores.map((adaptador) => [adaptador.nome, adaptador]),
    );
  }

  obter(nome: NomeProvedorPix): ProvedorPix {
    const adaptador = this.adaptadores.get(nome);
    if (adaptador === undefined) throw new ProvedorIndisponivel();
    return adaptador;
  }
}
