import 'express-session';
import type { AuthenticatedAccount } from './user.types.js';

declare module 'express-session' {
  interface SessionData {
    user?: AuthenticatedAccount;
  }
}
