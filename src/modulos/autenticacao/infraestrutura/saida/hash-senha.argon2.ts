import { Injectable } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';

import type { HashSenha } from '../../aplicacao/portas/hash-senha.porta';

/**
 * Hash de uma senha aleatória descartada, com os mesmos parâmetros dos hashes gravados.
 * Conferir contra ele gasta o mesmo tempo de um login real e nunca confere.
 */
const HASH_SEM_CONTA =
  '$argon2id$v=19$m=65536,t=3,p=4$iQhKzt7/JXAmGGolyjCCEw$YyjWyfUf8IFo0z/UGiaS0oiCIzwYnPi5q9z9tBx0It8';

/** argon2id com os parâmetros padrão da biblioteca (ARQUITETURA.md, seção 5.2). */
@Injectable()
export class HashSenhaArgon2 implements HashSenha {
  gerar(senha: string): Promise<string> {
    return hash(senha, { type: argon2id });
  }

  conferir(senha: string, hashGravado: string | null): Promise<boolean> {
    return verify(hashGravado === null ? HASH_SEM_CONTA : hashGravado, senha);
  }
}
