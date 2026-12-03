import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import * as jwt from 'jsonwebtoken';
import { GqlJwtRolesGuard } from './gql-jwt-roles.guard';
import { InternalApiKeyGuard } from './internal-api-key.guard';

describe('GraphQL Security Guards', () => {
  const mockGqlContext = (headers: Record<string, string>) => {
    const req: any = { headers };
    jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
      getContext: () => ({ req }),
    } as unknown as GqlExecutionContext);
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('GqlJwtRolesGuard', () => {
    it('allows a valid SELLER JWT on a seller/admin mutation', () => {
      process.env.JWT_ACCESS_SECRET = 'test-secret-key';
      const token = jwt.sign(
        { sub: 1, role: 'seller' },
        process.env.JWT_ACCESS_SECRET,
      );
      const reflector = new Reflector();
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue(['seller', 'admin']);

      const guard = new GqlJwtRolesGuard(reflector);
      expect(
        guard.canActivate(mockGqlContext({ authorization: `Bearer ${token}` })),
      ).toBe(true);
    });

    it('throws ForbiddenException when role is USER instead of SELLER/ADMIN', () => {
      process.env.JWT_ACCESS_SECRET = 'test-secret-key';
      const token = jwt.sign(
        { sub: 2, role: 'user' },
        process.env.JWT_ACCESS_SECRET,
      );
      const reflector = new Reflector();
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue(['seller', 'admin']);

      const guard = new GqlJwtRolesGuard(reflector);
      expect(() =>
        guard.canActivate(mockGqlContext({ authorization: `Bearer ${token}` })),
      ).toThrow(ForbiddenException);
    });

    it('throws UnauthorizedException when Authorization header is missing', () => {
      process.env.JWT_ACCESS_SECRET = 'test-secret-key';
      const guard = new GqlJwtRolesGuard(new Reflector());
      expect(() => guard.canActivate(mockGqlContext({}))).toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('InternalApiKeyGuard', () => {
    it('allows requests with matching x-internal-api-key', () => {
      process.env.CATALOG_INTERNAL_API_KEY = 'super-secret-internal-key';
      const guard = new InternalApiKeyGuard();
      expect(
        guard.canActivate(
          mockGqlContext({ 'x-internal-api-key': 'super-secret-internal-key' }),
        ),
      ).toBe(true);
    });

    it('rejects requests with wrong x-internal-api-key', () => {
      process.env.CATALOG_INTERNAL_API_KEY = 'super-secret-internal-key';
      const guard = new InternalApiKeyGuard();
      expect(() =>
        guard.canActivate(
          mockGqlContext({ 'x-internal-api-key': 'wrong-key' }),
        ),
      ).toThrow(UnauthorizedException);
    });
  });
});
