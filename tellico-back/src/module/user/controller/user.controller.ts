import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Request,
  UseGuards,
} from '@nestjs/common';
import { UserService } from '../service/user.service';
import { UpdateUserDto } from '../dto/update-user.dto';
import { AccessTokenGuard } from '../../auth/guards/accessToken.guard';
import { RoleGuard } from 'src/common/role-guard/role-guard.guard';
import { Roles } from 'src/common/decorators';
import { UserRole } from '../entities/user.entity';
import { AuthenticatedUserDto } from '../dto/authenticated-user.dto';

@Controller()
@UseGuards(AccessTokenGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @UseGuards(RoleGuard)
  @Roles(UserRole.ADMIN)
  @Get('users')
  async findAll() {
    return this.userService.findAll();
  }

  @Get(':id')
  async findById(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ) {
    this.assertOwnerOrAdmin(req.user, id);
    return this.userService.findById(id);
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateUserDto: UpdateUserDto,
    @Request() req: { user: AuthenticatedUserDto },
  ) {
    this.assertOwnerOrAdmin(req.user, id);
    return this.userService.update(id, updateUserDto);
  }

  @Delete(':id')
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ) {
    this.assertOwnerOrAdmin(req.user, id);
    return this.userService.remove(id);
  }

  private assertOwnerOrAdmin(
    user: AuthenticatedUserDto,
    targetUserId: number,
  ): void {
    if (user.sub !== targetUserId && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'You are not authorized to access or modify this user account',
      );
    }
  }
}
