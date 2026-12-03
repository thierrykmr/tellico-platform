import {
  Controller,
  Get,
  Post,
  Param,
  Delete,
  ParseIntPipe,
  Request,
  UseGuards,
  Query,
} from '@nestjs/common';
import { CartService } from '../service/cart.service';
import { CartEntity, CartStatus } from '../entities/cart.entity';
import { AuthenticatedUserDto } from 'src/module/user/dto/authenticated-user.dto';
import { AccessTokenGuard } from 'src/module/auth/guards/accessToken.guard';
import { RoleGuard } from 'src/common/role-guard/role-guard.guard';
import { Roles } from 'src/common/decorators';
import { UserRole } from 'src/module/user/entities/user.entity';

@Controller()
@UseGuards(AccessTokenGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get('my-carts')
  async findMyCart(
    @Request() req: { user: AuthenticatedUserDto },
    @Query('status') status?: CartStatus,
  ): Promise<{ message: string; data: CartEntity[] }> {
    const carts = await this.cartService.findByUserId(req.user.sub, status);
    return {
      message: 'Paniers récupérés avec succès',
      data: carts,
    };
  }

  @Get('active')
  async getActiveCart(
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: CartEntity }> {
    const cart = await this.cartService.findActiveCartByUserId(req.user.sub);
    return {
      message: 'Panier actif récupéré avec succès',
      data: cart,
    };
  }

  @Get('history')
  async getUserCartHistory(
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: CartEntity[] }> {
    const carts = await this.cartService.getUserCartHistory(req.user.sub);
    return {
      message: 'Historique des paniers récupéré avec succès',
      data: carts,
    };
  }

  @Get('my-stats')
  async getMyCartStats(
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{
    message: string;
    data: {
      total: number;
      open: number;
      ordered: number;
      cancelled: number;
    };
  }> {
    const stats = await this.cartService.getUserCartStats(req.user.sub);
    return {
      message: 'Statistiques des paniers récupérées avec succès',
      data: stats,
    };
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: CartEntity }> {
    const cart = await this.cartService.findOne(id, req.user.sub);
    return {
      message: 'Panier récupéré avec succès',
      data: cart,
    };
  }

  @Post(':id/order')
  async orderCart(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: CartEntity }> {
    const cart = await this.cartService.orderCart(id, req.user.sub);
    return {
      message: 'Commande passée avec succès',
      data: cart,
    };
  }

  @Post(':id/cancel')
  async cancelCart(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: CartEntity }> {
    const cart = await this.cartService.cancelCart(id, req.user.sub);
    return {
      message: 'Panier annulé avec succès',
      data: cart,
    };
  }

  @Get(':id/summary')
  async getCartSummary(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{
    message: string;
    data: {
      cart: CartEntity;
      itemsCount: number;
      uniqueProductsCount: number;
      totalAmount: number;
    };
  }> {
    const summary = await this.cartService.getCartSummary(id, req.user.sub);
    return {
      message: 'Résumé du panier récupéré avec succès',
      data: summary,
    };
  }

  @Delete(':id/clear')
  async clearCart(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: AuthenticatedUserDto },
  ): Promise<{ message: string; data: CartEntity }> {
    const cart = await this.cartService.clearCart(id, req.user.sub);
    return {
      message: 'Panier vidé avec succès',
      data: cart,
    };
  }
}

@Controller('admin/carts')
@UseGuards(AccessTokenGuard, RoleGuard)
@Roles(UserRole.ADMIN)
export class AdminCartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  async findAll(): Promise<{ message: string; data: CartEntity[] }> {
    const carts = await this.cartService.findAll();
    return {
      message: 'Tous les paniers récupérés avec succès',
      data: carts,
    };
  }

  @Get('by-status/:status')
  async getCartsByStatus(
    @Param('status') status: CartStatus,
  ): Promise<{ message: string; data: CartEntity[] }> {
    const carts = await this.cartService.getCartsByStatus(status);
    return {
      message: `Paniers avec le statut '${status}' récupérés avec succès`,
      data: carts,
    };
  }

  @Get('stats')
  async getCartStats(): Promise<{
    message: string;
    data: {
      total: number;
      open: number;
      ordered: number;
      cancelled: number;
    };
  }> {
    const stats = await this.cartService.getCartStats();
    return {
      message: 'Statistiques globales des paniers récupérées avec succès',
      data: stats,
    };
  }

  @Get('abandoned')
  async getAbandonedCarts(
    @Query('days') days?: number,
  ): Promise<{ message: string; data: CartEntity[] }> {
    const daysOld = days ? parseInt(days.toString(), 10) : 7;
    const carts = await this.cartService.getAbandonedCarts(daysOld);
    return {
      message: `Paniers abandonnés depuis ${daysOld} jours récupérés avec succès`,
      data: carts,
    };
  }
}
