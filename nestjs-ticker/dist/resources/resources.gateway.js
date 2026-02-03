"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResourcesGateway = void 0;
const websockets_1 = require("@nestjs/websockets");
const resources_service_1 = require("./resources.service");
const socket_io_1 = require("socket.io");
let ResourcesGateway = class ResourcesGateway {
    resourcesService;
    server;
    constructor(resourcesService) {
        this.resourcesService = resourcesService;
    }
    afterInit() {
        this.resourcesService.ticker$.subscribe((allStates) => {
            allStates.forEach((state, userId) => {
                this.server.to(userId).emit('resourceUpdate', state);
            });
        });
    }
    handleConnection(client) {
        const userId = client.id;
        console.log(`Client ${userId} connected`);
        client.join(userId);
        const state = this.resourcesService.initializeUser(userId);
        client.emit('init', state);
    }
    handleDisconnect(client) {
        console.log(`Client ${client.id} disconnected`);
    }
    handleBuild(client, data) {
        const userId = client.id;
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
            this.server.to(userId).emit('resourceUpdate', result.newState);
        }
        return result;
    }
    handleCheatAttempt(client, data) {
        return { success: false, message: 'Server is authoritative. You cannot set resources.' };
    }
};
exports.ResourcesGateway = ResourcesGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Server)
], ResourcesGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('build'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], ResourcesGateway.prototype, "handleBuild", null);
__decorate([
    (0, websockets_1.SubscribeMessage)('cheat_set_resources'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", void 0)
], ResourcesGateway.prototype, "handleCheatAttempt", null);
exports.ResourcesGateway = ResourcesGateway = __decorate([
    (0, websockets_1.WebSocketGateway)({ cors: true }),
    __metadata("design:paramtypes", [resources_service_1.ResourcesService])
], ResourcesGateway);
//# sourceMappingURL=resources.gateway.js.map