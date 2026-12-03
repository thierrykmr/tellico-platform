import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Roles } from 'src/common/decorators';
import { RoleGuard } from 'src/common/role-guard/role-guard.guard';
import { AccessTokenGuard } from 'src/module/auth/guards/accessToken.guard';
import { AuthenticatedUserDto } from 'src/module/user/dto/authenticated-user.dto';
import { UserRole } from 'src/module/user/entities/user.entity';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { PaymentEntity } from '../entities/payment.entity';
import { PaymentService } from '../service/payment.service';

@Controller()
@UseGuards(AccessTokenGuard)
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async processPayment(
    @Body() createPaymentDto: CreatePaymentDto,
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: PaymentEntity }> {
    const payment = await this.paymentService.processPayment(
      createPaymentDto,
      req.user.sub,
    );
    return {
      message: 'Paiement traité avec succès',
      data: payment,
    };
  }

  @Get('my-payments')
  async findMyPayments(
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: PaymentEntity[] }> {
    const payments = await this.paymentService.findMyPayments(req.user.sub);
    return {
      message: 'Historique des paiements récupéré avec succès',
      data: payments,
    };
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: PaymentEntity }> {
    const payment = await this.paymentService.findOne(id, req.user);
    return {
      message: 'Paiement récupéré avec succès',
      data: payment,
    };
  }

  @UseGuards(RoleGuard)
  @Roles(UserRole.ADMIN)
  @Post(':id/refund')
  @HttpCode(HttpStatus.OK)
  async refund(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ message: string; data: PaymentEntity }> {
    const payment = await this.paymentService.refundPayment(id);
    return {
      message: 'Paiement remboursé avec succès',
      data: payment,
    };
  }
}
