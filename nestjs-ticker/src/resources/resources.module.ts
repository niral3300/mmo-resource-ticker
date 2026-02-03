import { Module } from '@nestjs/common';
import { ResourcesService } from './resources.service';
import { ResourcesGateway } from './resources.gateway';

@Module({
  providers: [ResourcesService, ResourcesGateway]
})
export class ResourcesModule {}
