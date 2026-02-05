export interface MapData {
  floorColor: number;
  skyColor: number;
  fogDensity?: number;
  wallColor: number;
  crateColor: number;
  arenaSize: number;
  walls: Array<{ x: number; z: number; w: number; d: number; h?: number }>;
  crates: Array<{ x: number; z: number; s?: number }>;
  platforms: Array<{
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
  }>;
}
