import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  OutboxEventEntity,
  OutboxStatus,
} from './entities/outbox-event.entity';
import { KafkaProducerService } from './kafka-producer.service';
import { OutboxRelayService } from './outbox-relay.service';

describe('OutboxRelayService', () => {
  let service: OutboxRelayService;
  let outboxRepo: { find: jest.Mock; save: jest.Mock };
  let kafkaProducer: { isEnabled: jest.Mock; publish: jest.Mock };

  beforeEach(async () => {
    outboxRepo = {
      find: jest.fn(),
      save: jest.fn((data) => Promise.resolve(data)),
    };
    kafkaProducer = {
      isEnabled: jest.fn().mockReturnValue(false),
      publish: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboxRelayService,
        { provide: getRepositoryToken(OutboxEventEntity), useValue: outboxRepo },
        { provide: KafkaProducerService, useValue: kafkaProducer },
      ],
    }).compile();

    service = module.get<OutboxRelayService>(OutboxRelayService);
  });

  it('publishes pending events wrapped in TellicoEventEnvelopeV1 and marks them PUBLISHED', async () => {
    const pending = {
      id: 1,
      eventId: '11111111-1111-4111-8111-111111111111',
      topic: 'tellico.orders.v1',
      eventType: 'order.placed',
      schemaVersion: 'v1',
      aggregateId: '42',
      payload: { cartId: 42 },
      traceId: 'abc123',
      status: OutboxStatus.PENDING,
      retryCount: 0,
      createdAt: new Date('2026-12-02T22:00:00.000Z'),
    };
    outboxRepo.find.mockResolvedValue([pending]);

    const published = await service.flushPendingEvents();

    expect(published).toBe(1);
    expect(kafkaProducer.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'tellico.orders.v1',
        key: '42',
      }),
    );
    const publishedEnvelope = JSON.parse(
      kafkaProducer.publish.mock.calls[0][0].value,
    );
    expect(publishedEnvelope).toEqual(
      expect.objectContaining({
        eventId: '11111111-1111-4111-8111-111111111111',
        eventType: 'order.placed',
        schemaVersion: 'v1',
        producer: 'tellico-core',
        traceId: 'abc123',
        payload: { cartId: 42 },
      }),
    );
    expect(pending.status).toBe(OutboxStatus.PUBLISHED);
  });

  it('moves an event to DEAD_LETTER after reaching max retries', async () => {
    const failing = {
      id: 2,
      eventId: '22222222-2222-4222-8222-222222222222',
      topic: 'tellico.payments.v1',
      eventType: 'payment.completed',
      schemaVersion: 'v1',
      aggregateId: '7',
      payload: { paymentId: '7' },
      traceId: null,
      status: OutboxStatus.PENDING,
      retryCount: 4,
      createdAt: new Date('2026-12-02T22:00:00.000Z'),
    };
    outboxRepo.find.mockResolvedValue([failing]);
    kafkaProducer.publish.mockRejectedValue(new Error('Broker unreachable'));

    const published = await service.flushPendingEvents();

    expect(published).toBe(0);
    expect(failing.retryCount).toBe(5);
    expect(failing.status).toBe(OutboxStatus.DEAD_LETTER);
  });
});
