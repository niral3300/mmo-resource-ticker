"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResourcesService = void 0;
const common_1 = require("@nestjs/common");
const rxjs_1 = require("rxjs");
let ResourcesService = class ResourcesService {
    resources = new Map();
    TICK_RATE_MS = 1000;
    ticker$ = new rxjs_1.Subject();
    onModuleInit() {
        this.startTicker();
    }
    startTicker() {
        setInterval(() => {
            this.tick();
        }, this.TICK_RATE_MS);
    }
    tick() {
        const now = Date.now();
        this.resources.forEach((state, userId) => {
            const deltaSeconds = (now - state.lastUpdated) / 1000;
            state.wood += state.generationRate.wood * deltaSeconds;
            state.gold += state.generationRate.gold * deltaSeconds;
            state.lastUpdated = now;
        });
        this.ticker$.next(this.resources);
    }
    initializeUser(userId) {
        if (!this.resources.has(userId)) {
            this.resources.set(userId, {
                wood: 100,
                gold: 50,
                lastUpdated: Date.now(),
                generationRate: { wood: 10, gold: 5 },
            });
        }
        return this.resources.get(userId);
    }
    getState(userId) {
        return this.resources.get(userId);
    }
    buildItem(userId, cost) {
        const state = this.resources.get(userId);
        if (!state)
            return { success: false, message: 'User not found' };
        if (state.wood < cost.wood || state.gold < cost.gold) {
            return { success: false, message: 'Insufficient resources' };
        }
        state.wood -= cost.wood;
        state.gold -= cost.gold;
        return { success: true, newState: state };
    }
};
exports.ResourcesService = ResourcesService;
exports.ResourcesService = ResourcesService = __decorate([
    (0, common_1.Injectable)()
], ResourcesService);
//# sourceMappingURL=resources.service.js.map