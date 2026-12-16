import { Policy } from '@nestjs/authorization';
import type { AuthenticatedAccount } from './user.types.js';

@Policy()
export class AdministratorPolicy {
  manage(user: AuthenticatedAccount | null): boolean {
    return user?.role === 'ADMIN';
  }

  take(user: AuthenticatedAccount | null): boolean {
    return user?.role === 'TESTER';
  }
}
