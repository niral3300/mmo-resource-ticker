import { WebSocketGateway, SubscribeMessage, MessageBody, ConnectedSocket, WebSocketServer, OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { ResourcesService } from './resources.service';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: true })
export class ResourcesGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(private readonly resourcesService: ResourcesService) { }

  afterInit() {
    // Subscribe to service updates and broadcast
    this.resourcesService.ticker$.subscribe((allStates) => {
      allStates.forEach((state, userId) => {
        // In a real app, use rooms: this.server.to(userId).emit(...)
        // For this demo, we assume the simple userId is the socketId or just emit to specific socket if mapped
        // Ideally, map userId -> socketId.
        // For simplicity: We will just emit to the specific room named 'userId'
        this.server.to(userId).emit('resourceUpdate', state);
      });
    });
  }

  handleConnection(client: Socket) {
    const userId = client.id; // Simple ID for demo
    console.log(`Client ${userId} connected`);
    client.join(userId);

    // Initialize state
    const state = this.resourcesService.initializeUser(userId);
    client.emit('init', state);
  }

  handleDisconnect(client: Socket) {
    console.log(`Client ${client.id} disconnected`);
  }

  @SubscribeMessage('build')
  handleBuild(@ConnectedSocket() client: Socket, @MessageBody() data: { type: string }) {
    const userId = client.id;
    // Hardcoded costs for demo
    const costs = {
      'mine': { wood: 50, gold: 10 },
      'farm': { wood: 20, gold: 20 },
    };

    const cost = costs[data.type];
    if (!cost) {
      return { success: false, message: 'Unknown building type' };
    }

    const result = this.resourcesService.buildItem(userId, cost);
    if (result.success) {
      // Emit immediate update or wait for ticker?
      // Immediate update is good for UI responsiveness
      this.server.to(userId).emit('resourceUpdate', result.newState);
    }
    return result;
  }

  // Anti-cheat test: Client tries to set resources directly
  @SubscribeMessage('cheat_set_resources')
  handleCheatAttempt(@ConnectedSocket() client: Socket, @MessageBody() data: any) {
    return { success: false, message: 'Server is authoritative. You cannot set resources.' };
  }
}
