import { Injectable, OnModuleInit } from '@nestjs/common';
import { Subject } from 'rxjs';

export interface ResourceState {
    wood: number;
    gold: number;
    lastUpdated: number;
    generationRate: {
        wood: number;
        gold: number;
    };
}

@Injectable()
export class ResourcesService implements OnModuleInit {
    private resources = new Map<string, ResourceState>();
    private readonly TICK_RATE_MS = 1000;

    // Event stream for ticker updates
    public ticker$ = new Subject<Map<string, ResourceState>>();

    onModuleInit() {
        this.startTicker();
    }

    private startTicker() {
        setInterval(() => {
            this.tick();
        }, this.TICK_RATE_MS);
    }

    private tick() {
        const now = Date.now();
        this.resources.forEach((state, userId) => {
            // Calculate delta based on time to be robust against lag
            const deltaSeconds = (now - state.lastUpdated) / 1000;

            state.wood += state.generationRate.wood * deltaSeconds;
            state.gold += state.generationRate.gold * deltaSeconds;
            state.lastUpdated = now;
        });

        // Emit new state
        this.ticker$.next(this.resources);
    }

    initializeUser(userId: string) {
        if (!this.resources.has(userId)) {
            this.resources.set(userId, {
                wood: 100,
                gold: 50,
                lastUpdated: Date.now(),
                generationRate: { wood: 10, gold: 5 }, // 10 wood/sec, 5 gold/sec
            });
        }
        return this.resources.get(userId);
    }

    getState(userId: string) {
        return this.resources.get(userId);
    }

    // Anti-cheat: Validation happens here. Client cannot set resources directly.
    buildItem(userId: string, cost: { wood: number; gold: number }) {
        const state = this.resources.get(userId);
        if (!state) return { success: false, message: 'User not found' };

        if (state.wood < cost.wood || state.gold < cost.gold) {
            return { success: false, message: 'Insufficient resources' };
        }

        state.wood -= cost.wood;
        state.gold -= cost.gold;
        // We don't update lastUpdated here, just values. Ticker handles time.

        return { success: true, newState: state };
    }
}
