import { Logger } from '@nestjs/common';

const registro = new Logger('Entregas');

/** Sem URL ou sem chave, o serviço de mapas fica "indisponível" (S6-5); o aviso nunca traz a chave. */
export function servicoConfigurado(
  nome: string,
  { url, chave }: { url: string | null; chave: string | null },
): { url: string; chave: string } | null {
  if (url !== null && chave !== null) return { url, chave };
  registro.warn(
    `${nome}: URL ou chave não configurada; o serviço de mapas fica indisponível.`,
  );
  return null;
}
