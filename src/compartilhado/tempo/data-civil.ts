/** Dia, mês e ano do instante no fuso pedido, como `AAAA-MM-DD`. */
export function dataCivilNoFuso(instante: Date, fuso: string): string {
  const { year, month, day } = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: fuso,
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(instante)
      .map(({ type, value }) => [type, value]),
  );
  return `${year}-${month}-${day}`;
}
