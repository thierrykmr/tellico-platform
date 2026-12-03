import {
  Entity,
  Column,
  OneToMany,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { BaseEntity } from '../../../common/base.entity';
import { ProductEntity } from '../../product/entities/product.entity';
import { CartEntity } from '../../cart/entities/cart.entity';
import { HistoryEntity } from '../../history/entities/history.entity';
import { ComplaintEntity } from 'src/module/complaint/entities/complaint.entity';
import { SupportRequestEntity } from 'src/module/supportRequest/entities/supportRequest.entity';
import { InvoiceEntity } from 'src/module/invoice/entities/invoice.entity';


export enum UserRole {
  ADMIN = 'admin',
  SELLER = 'seller',
  USER = 'user',
}

@Entity({ name: 'users' })
export class UserEntity extends BaseEntity {
  @Column({ type: 'varchar', nullable: false })
  firstName: string;

  @Column({ type: 'varchar', nullable: false })
  lastName: string;

  @Column({ type: 'varchar', unique: true, nullable: false })
  email: string;

  @Exclude()
  @Column({ type: 'varchar', nullable: true, name: 'refresh_token', unique: true })
  refreshToken: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string;

  @Exclude()
  @Column({ type: 'varchar' })
  password: string;

@Column({ type: 'enum', enum: UserRole, default: UserRole.USER })
role: UserRole;

@Column({ type: 'varchar', nullable: true })
location: string;

@Column({ type: 'boolean', default: true })
isActive: boolean;

//relations
@OneToMany(() => ProductEntity, (product) => product.user)
products: ProductEntity[];

@OneToMany(() => CartEntity, (cart) => cart.user)
carts: CartEntity[];

@OneToMany(() => HistoryEntity, (history) => history.user)
histories: HistoryEntity[];

@OneToMany(() => InvoiceEntity, (invoice) => invoice.user)
invoices: InvoiceEntity[];

@OneToMany(() => ComplaintEntity, (complaint) => complaint.user)
complaints: ComplaintEntity[];

@OneToMany(() => SupportRequestEntity, (supportRequest) => supportRequest.user)
supportRequests: SupportRequestEntity[];


}