import type { LoggerService } from '@nestjs/common';

/** Texto de uma mensagem do log: a estruturada vira JSON, para o teste achar os campos nele. */
function texto(valor: unknown): string {
  return typeof valor === 'object' && valor !== null
    ? JSON.stringify(valor)
    : String(valor);
}

/** Logger em memória: guarda os registros de erro para o teste conferir o que foi para o log. */
export class RegistroFalso implements LoggerService {
  readonly erros: string[] = [];
  readonly avisos: string[] = [];
  readonly infos: string[] = [];

  log(mensagem: unknown, ...complementos: unknown[]): void {
    this.infos.push([mensagem, ...complementos].map(texto).join(' '));
  }

  debug(): void {}
  verbose(): void {}

  warn(mensagem: unknown, ...complementos: unknown[]): void {
    this.avisos.push([mensagem, ...complementos].map(texto).join(' '));
  }

  error(mensagem: unknown, ...complementos: unknown[]): void {
    this.erros.push([mensagem, ...complementos].map(texto).join(' '));
  }
}
