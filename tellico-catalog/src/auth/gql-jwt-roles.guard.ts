import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import * as jwt from 'jsonwebtoken';

export const GQL_ROLES_KEY = 'gql_roles';
export const GqlRoles = (...roles: string[]) => SetMetadata(GQL_ROLES_KEY, roles);

interface JwtPayload {
  sub: number;
  email?: string;
  role?: string;
}

@Injectable()
export class GqlJwtRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const gqlCtx = GqlExecutionContext.create(context);
    const req = gqlCtx.getContext()?.req;
    const authHeader: string | undefined = req?.headers?.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) {
      throw new UnauthorizedException('JWT verification secret not configured');
    }

    let payload: JwtPayload;
    // Catch JWT verification failures (expired, tampered, malformed) cleanly
    try {
      payload = jwt.verify(token, secret) as unknown as JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    req.user = payload;

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      GQL_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    if (!payload.role || !requiredRoles.includes(payload.role)) {
      throw new ForbiddenException('Insufficient permissions for this mutation');
    }

    return true;
  }
}
