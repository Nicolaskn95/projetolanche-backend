/** Lê o corpo de uma resposta HTTP como JSON; texto que não é JSON dá `undefined`, sem lançar. */
export function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}
