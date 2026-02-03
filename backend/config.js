export const config = {
  port: process.env.PORT || 3001,
  jwtSecret: process.env.JWT_SECRET || 'steppe-khanate-alpha-secret',
  mapSize: 41,
  tickIntervalMs: 1000,
  buildingCosts: {
    main: { wood: 30, clay: 20, iron: 25, crop: 10 },
    barracks: { wood: 80, clay: 40, iron: 70, crop: 30 },
    warehouse: { wood: 60, clay: 80, iron: 40, crop: 20 },
    granary: { wood: 40, clay: 50, iron: 30, crop: 20 },
    rally_point: { wood: 50, clay: 70, iron: 40, crop: 30 },
  },
  troopCosts: {
    scout: { wood: 0, clay: 0, iron: 0, crop: 10 },
    raider: { wood: 40, clay: 30, iron: 40, crop: 10 },
    rider: { wood: 70, clay: 80, iron: 10, crop: 20 },
  },
  troopTrainTimes: { scout: 1, raider: 2, rider: 3 },
};
