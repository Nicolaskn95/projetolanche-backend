import { fabricaErroDeCampo } from '../erros/erro-de-campo';

/** Onde a página anterior parou: o par (data, `_id`) do último item, na ordem decrescente das listas. */
export interface PosicaoCursor {
  readonly data: Date;
  readonly id: string;
}

export interface Pagina<T> {
  readonly itens: T[];
  /** `null` na última página. */
  readonly proximoCursor: string | null;
}

const SEPARADOR = '|';
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const FORMATO_ID = /^[0-9a-f]{24}$/;

const cursorIlegivel = fabricaErroDeCampo(
  'VALIDACAO',
  'Confira os campos informados.',
  'cursor',
  'Página inválida.',
);

/** Cursor opaco da próxima página (base64url de `data|id`). */
export function montarCursor({ data, id }: PosicaoCursor): string {
  return Buffer.from(`${data.toISOString()}${SEPARADOR}${id}`).toString(
    'base64url',
  );
}

/** Lê um cursor montado por `montarCursor`; qualquer outra coisa é VALIDACAO no campo `cursor`. */
export function lerCursor(cursor: string): PosicaoCursor {
  const partes = Buffer.from(cursor, 'base64url')
    .toString('utf8')
    .split(SEPARADOR);
  const [dataTexto, id] = partes;
  const valido =
    partes.length === 2 && FORMATO_DATA.test(dataTexto) && FORMATO_ID.test(id);
  if (!valido || Number.isNaN(Date.parse(dataTexto))) throw cursorIlegivel();
  return { data: new Date(dataTexto), id };
}

/**
 * Corta `lidos` (a consulta pede um item além do tamanho da página) e, se sobrou item, devolve o
 * cursor do último item da página.
 */
export function paginar<T>(
  lidos: readonly T[],
  tamanho: number,
  posicaoDe: (item: T) => PosicaoCursor,
): Pagina<T> {
  const itens = lidos.slice(0, tamanho);
  const ultimo = itens[itens.length - 1];
  const temMais = lidos.length > tamanho;
  return {
    itens,
    proximoCursor: temMais ? montarCursor(posicaoDe(ultimo)) : null,
  };
}
