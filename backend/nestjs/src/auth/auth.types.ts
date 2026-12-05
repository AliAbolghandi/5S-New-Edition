import type { Request } from 'express';

export interface AuthenticatedUser {
  userId: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  roleCode: string;
}

export type AuthenticatedRequest = Request & {
  authUser?: AuthenticatedUser;
};
