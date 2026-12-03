import { BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { UserService } from 'src/module/user/service/user.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let userService: jest.Mocked<Partial<UserService>>;
  let jwtService: jest.Mocked<Partial<JwtService>>;
  let eventEmitter: jest.Mocked<Partial<EventEmitter2>>;

  beforeEach(async () => {
    userService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      updateRefreshToken: jest.fn().mockResolvedValue(undefined),
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed-jwt-token'),
    };
    eventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UserService, useValue: userService },
        { provide: JwtService, useValue: jwtService },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('rejects signUp when password and confirmPassword do not match', async () => {
    await expect(
      service.signUp({
        email: 'user@example.com',
        password: 'Password123!',
        confirmPassword: 'DifferentPassword!',
        firstName: 'Ada',
        lastName: 'Lovelace',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('revokes refreshToken with null on logout', async () => {
    await service.logout(42);
    expect(userService.updateRefreshToken).toHaveBeenCalledWith(42, null);
  });
});
