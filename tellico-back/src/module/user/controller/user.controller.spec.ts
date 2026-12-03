import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserController } from './user.controller';
import { UserService } from '../service/user.service';
import { UserRole } from '../entities/user.entity';

describe('UserController', () => {
  let controller: UserController;
  let userService: jest.Mocked<Partial<UserService>>;

  beforeEach(async () => {
    userService = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue({ id: 1, email: 'a@b.com' } as any),
      update: jest.fn().mockResolvedValue({ id: 1 } as any),
      remove: jest.fn().mockResolvedValue({ id: 1 } as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [{ provide: UserService, useValue: userService }],
    }).compile();

    controller = module.get<UserController>(UserController);
  });

  it('allows a user to read their own account', async () => {
    const req = { user: { sub: 1, role: UserRole.USER } as any };
    await controller.findById(1, req);
    expect(userService.findById).toHaveBeenCalledWith(1);
  });

  it('forbids a user from reading another user account', async () => {
    const req = { user: { sub: 2, role: UserRole.USER } as any };
    await expect(controller.findById(1, req)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('allows an admin to read any user account', async () => {
    const req = { user: { sub: 99, role: UserRole.ADMIN } as any };
    await controller.findById(1, req);
    expect(userService.findById).toHaveBeenCalledWith(1);
  });
});
