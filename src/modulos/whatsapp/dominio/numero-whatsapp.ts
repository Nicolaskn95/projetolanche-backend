/** Telefone brasileiro com DDD (10 ou 11 dígitos) → número com `55`; `null` se não for um. */
export function numeroParaEnvio(telefone: string): string | null {
  const digitos = telefone.replace(/\D/g, '');
  if (/^\d{10,11}$/.test(digitos)) return `55${digitos}`;
  return /^55\d{10,11}$/.test(digitos) ? digitos : null;
}
