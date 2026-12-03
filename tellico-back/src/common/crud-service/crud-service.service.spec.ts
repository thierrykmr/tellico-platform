import { CrudService } from './crud-service.service';

describe('CrudService', () => {
  let service: CrudService;

  beforeEach(() => {
    const mockRepository = {
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };
    service = new CrudService(mockRepository);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
