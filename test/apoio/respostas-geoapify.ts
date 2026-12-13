/**
 * Respostas fictícias no formato documentado do Geoapify (apidocs.geoapify.com), com pontos públicos de praças.
 * Nenhuma foi obtida chamando o provedor.
 */
export const PRACA_SE = { latitude: -23.55052, longitude: -46.63331 };
export const PRACA_DA_LIBERDADE = { latitude: -23.55845, longitude: -46.63502 };

/** O `match_type` fica `full_match` de propósito: o provedor o devolve até para rua trocada. */
export const buscaPrecisa = (rua: number = 1, numero: number = 1): string =>
  JSON.stringify({
    results: [
      {
        lat: PRACA_SE.latitude,
        lon: PRACA_SE.longitude,
        formatted: 'Praça da Sé, São Paulo - SP, Brasil',
        result_type: 'street',
        rank: {
          confidence: 1,
          confidence_street_level: rua,
          confidence_building_level: numero,
          match_type: 'full_match',
        },
      },
    ],
    query: { text: 'fictício' },
  });

export const buscaVazia = JSON.stringify({ results: [], query: {} });

export const reversaCompleta = JSON.stringify({
  results: [
    {
      housenumber: '100',
      street: 'Praça da Sé',
      suburb: 'Sé',
      city: 'São Paulo',
      state: 'São Paulo',
      state_code: 'SP',
      postcode: '01001-000',
      country_code: 'br',
      lat: PRACA_SE.latitude,
      lon: PRACA_SE.longitude,
    },
  ],
});

export const rotaDe = (metros: number): string =>
  JSON.stringify({
    properties: { mode: 'drive' },
    results: [{ distance: metros, distance_units: 'meters', time: 600 }],
  });
