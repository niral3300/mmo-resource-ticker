import { OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { ResourcesService } from './resources.service';
import { Server, Socket } from 'socket.io';
export declare class ResourcesGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
    private readonly resourcesService;
    server: Server;
    constructor(resourcesService: ResourcesService);
    afterInit(): void;
    handleConnection(client: Socket): void;
    handleDisconnect(client: Socket): void;
    handleBuild(client: Socket, data: {
        type: string;
    }): {
        success: boolean;
        newState: import("./resources.service").ResourceState;
        message?: undefined;
    } | {
        success: boolean;
        message: string;
    };
    handleCheatAttempt(client: Socket, data: any): {
        success: boolean;
        message: string;
    };
}
