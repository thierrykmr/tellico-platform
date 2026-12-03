import { EntityManager } from 'typeorm';
import {
  OutboxEventEntity,
  OutboxStatus,
} from './entities/outbox-event.entity';
import { OutboxService } from './outbox.service';

describe('OutboxService', () => {
  let service: OutboxService;

  beforeEach(() => {
    service = new OutboxService();
  });

  it('enqueues a PENDING outbox event inside the provided EntityManager', async () => {
    const manager = {
      create: jest.fn((_entity, data) => data),
      save: jest.fn((_entity, data) => Promise.resolve({ id: 1, ...data })),
    } as unknown as EntityManager;

    const result = await service.enqueue(manager, {
      topic: 'tellico.orders.v1',
      eventType: 'order.placed',
      aggregateId: '42',
      payload: { cartId: 42 },
    });

    expect(result.status).toBe(OutboxStatus.PENDING);
    expect(result.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(result.schemaVersion).toBe('v1');
    expect(manager.save).toHaveBeenCalledWith(
      OutboxEventEntity,
      expect.objectContaining({
        topic: 'tellico.orders.v1',
        eventType: 'order.placed',
        aggregateId: '42',
      }),
    );
  });
});
