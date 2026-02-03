import { OnModuleInit } from '@nestjs/common';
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
export declare class ResourcesService implements OnModuleInit {
    private resources;
    private readonly TICK_RATE_MS;
    ticker$: Subject<Map<string, ResourceState>>;
    onModuleInit(): void;
    private startTicker;
    private tick;
    initializeUser(userId: string): ResourceState | undefined;
    getState(userId: string): ResourceState | undefined;
    buildItem(userId: string, cost: {
        wood: number;
        gold: number;
    }): {
        success: boolean;
        message: string;
        newState?: undefined;
    } | {
        success: boolean;
        newState: ResourceState;
        message?: undefined;
    };
}
