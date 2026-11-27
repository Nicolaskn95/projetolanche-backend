import type { LoggerService } from '@nestjs/common';

/** Logger em memória: guarda os registros de erro para o teste conferir o que foi para o log. */
export class RegistroFalso implements LoggerService {
  readonly erros: string[] = [];
  readonly avisos: string[] = [];
  readonly infos: string[] = [];

  log(mensagem: unknown, ...complementos: unknown[]): void {
    this.infos.push([mensagem, ...complementos].map(String).join(' '));
  }

  debug(): void {}
  verbose(): void {}

  warn(mensagem: unknown, ...complementos: unknown[]): void {
    this.avisos.push([mensagem, ...complementos].map(String).join(' '));
  }

  error(mensagem: unknown, ...complementos: unknown[]): void {
    this.erros.push([mensagem, ...complementos].map(String).join(' '));
  }
}
