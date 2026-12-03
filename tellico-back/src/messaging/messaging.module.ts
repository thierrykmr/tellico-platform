import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OutboxEventEntity } from './entities/outbox-event.entity';
import { KafkaProducerService } from './kafka-producer.service';
import { OutboxRelayService } from './outbox-relay.service';
import { OutboxService } from './outbox.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([OutboxEventEntity])],
  providers: [KafkaProducerService, OutboxService, OutboxRelayService],
  exports: [OutboxService, KafkaProducerService],
})
export class MessagingModule {}
