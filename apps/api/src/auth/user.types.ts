export type AuthenticatedAccount = {
  id: string;
  username: string;
  role: 'ADMIN' | 'TESTER';
};
