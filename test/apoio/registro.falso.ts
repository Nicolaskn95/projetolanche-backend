import type { LoggerService } from '@nestjs/common';

/** Logger em memória: guarda os registros de erro para o teste conferir o que foi para o log. */
export class RegistroFalso implements LoggerService {
  readonly erros: string[] = [];

  log(): void {}
  warn(): void {}
  debug(): void {}
  verbose(): void {}

  error(mensagem: unknown, ...complementos: unknown[]): void {
    this.erros.push([mensagem, ...complementos].map(String).join(' '));
  }
}
