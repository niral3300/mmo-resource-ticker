import { Test, TestingModule } from '@nestjs/testing';
import { ResourcesGateway } from './resources.gateway';

describe('ResourcesGateway', () => {
  let gateway: ResourcesGateway;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ResourcesGateway],
    }).compile();

    gateway = module.get<ResourcesGateway>(ResourcesGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });
});
