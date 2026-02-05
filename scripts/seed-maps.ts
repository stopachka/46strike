import "dotenv/config";
import { id } from "@instantdb/admin";
import { adminDb } from "../src/lib/adminDb";
import type { MapData } from "../src/lib/mapData";

const maps: Array<{ name: string; data: MapData }> = [
  {
    name: "Dust Arena",
    data: {
      floorColor: 0xc2a463,
      skyColor: 0xe8d5a3,
      fogDensity: 0.01,
      wallColor: 0xb89a5a,
      crateColor: 0x8b6914,
      arenaSize: 60,
      walls: [
        // Inner cross walls
        { x: -8, z: -8, w: 12, d: 0.5 },
        { x: 8, z: 8, w: 12, d: 0.5 },
        { x: 0, z: -16, w: 0.5, d: 10 },
        { x: 0, z: 16, w: 0.5, d: 10 },
        // Side cover
        { x: -20, z: 0, w: 6, d: 0.5 },
        { x: 20, z: 0, w: 6, d: 0.5 },
        // Corner L-shapes
        { x: -22, z: -22, w: 8, d: 0.5 },
        { x: -22, z: -22, w: 0.5, d: 8 },
        { x: 22, z: 22, w: 8, d: 0.5 },
        { x: 22, z: 22, w: 0.5, d: 8 },
      ],
      crates: [
        { x: -15, z: -15, s: 2 },
        { x: 15, z: -15, s: 2 },
        { x: -15, z: 15, s: 2 },
        { x: 15, z: 15, s: 2 },
        { x: -5, z: 3, s: 1.5 },
        { x: 5, z: -3, s: 1.5 },
        { x: 10, z: -10, s: 1.8 },
        { x: -10, z: 10, s: 1.8 },
        { x: -20, z: 0, s: 2 },
        { x: 20, z: 0, s: 2 },
      ],
      platforms: [
        { x: 0, z: 0, w: 4, d: 4, h: 1.2 },
        { x: -18, z: -18, w: 3, d: 3, h: 0.8 },
        { x: 18, z: 18, w: 3, d: 3, h: 0.8 },
      ],
    },
  },
  {
    name: "Nuke Zone",
    data: {
      floorColor: 0x4a4a4a,
      skyColor: 0x8a9a7a,
      fogDensity: 0.015,
      wallColor: 0x6a6a6a,
      crateColor: 0x3d5c3a,
      arenaSize: 70,
      walls: [
        // Central building outline
        { x: 0, z: -6, w: 14, d: 0.5 },
        { x: 0, z: 6, w: 14, d: 0.5 },
        { x: -7, z: 0, w: 0.5, d: 12 },
        { x: 7, z: 0, w: 0.5, d: 12 },
        // Corridors
        { x: -18, z: -12, w: 0.5, d: 16 },
        { x: 18, z: 12, w: 0.5, d: 16 },
        // Sniper walls
        { x: -25, z: -25, w: 10, d: 0.5, h: 3 },
        { x: 25, z: 25, w: 10, d: 0.5, h: 3 },
        // Mid lanes
        { x: -12, z: 18, w: 8, d: 0.5 },
        { x: 12, z: -18, w: 8, d: 0.5 },
      ],
      crates: [
        { x: -3, z: -3, s: 1.5 },
        { x: 3, z: 3, s: 1.5 },
        { x: -24, z: 0, s: 2.2 },
        { x: 24, z: 0, s: 2.2 },
        { x: 0, z: -24, s: 2 },
        { x: 0, z: 24, s: 2 },
        { x: -12, z: -12, s: 1.8 },
        { x: 12, z: 12, s: 1.8 },
        { x: -28, z: 15, s: 1.5 },
        { x: 28, z: -15, s: 1.5 },
        { x: -15, z: 28, s: 1.5 },
        { x: 15, z: -28, s: 1.5 },
      ],
      platforms: [
        { x: 0, z: 0, w: 5, d: 5, h: 1.5 },
        { x: -25, z: -25, w: 4, d: 4, h: 1.0 },
        { x: 25, z: 25, w: 4, d: 4, h: 1.0 },
        { x: -25, z: 25, w: 3, d: 3, h: 0.6 },
        { x: 25, z: -25, w: 3, d: 3, h: 0.6 },
      ],
    },
  },
  {
    name: "Inferno Alley",
    data: {
      floorColor: 0x7a4a3a,
      skyColor: 0xd4744a,
      fogDensity: 0.018,
      wallColor: 0x8b4513,
      crateColor: 0xa0522d,
      arenaSize: 50,
      walls: [
        // Tight parallel corridors
        { x: -10, z: 0, w: 0.5, d: 40 },
        { x: 10, z: 0, w: 0.5, d: 40 },
        // Cross connectors
        { x: 0, z: -12, w: 20, d: 0.5 },
        { x: 0, z: 12, w: 20, d: 0.5 },
        { x: 0, z: 0, w: 8, d: 0.5 },
        // Dead-end pockets
        { x: -18, z: -8, w: 6, d: 0.5 },
        { x: -18, z: -8, w: 0.5, d: 6 },
        { x: 18, z: 8, w: 6, d: 0.5 },
        { x: 18, z: 8, w: 0.5, d: 6 },
        // Sniper windows
        { x: -5, z: -20, w: 3, d: 0.5, h: 3 },
        { x: 5, z: 20, w: 3, d: 0.5, h: 3 },
      ],
      crates: [
        { x: -5, z: -5, s: 1.5 },
        { x: 5, z: 5, s: 1.5 },
        { x: -5, z: 5, s: 1.3 },
        { x: 5, z: -5, s: 1.3 },
        { x: 0, z: -18, s: 2 },
        { x: 0, z: 18, s: 2 },
        { x: -16, z: -16, s: 1.8 },
        { x: 16, z: 16, s: 1.8 },
        { x: -16, z: 16, s: 1.5 },
        { x: 16, z: -16, s: 1.5 },
      ],
      platforms: [
        { x: 0, z: 0, w: 3, d: 3, h: 1.0 },
        { x: -15, z: 0, w: 2.5, d: 5, h: 0.8 },
        { x: 15, z: 0, w: 2.5, d: 5, h: 0.8 },
      ],
    },
  },
  {
    name: "Arctic Base",
    data: {
      floorColor: 0xc8d8e8,
      skyColor: 0xa0c0e0,
      fogDensity: 0.012,
      wallColor: 0x8899aa,
      crateColor: 0x556677,
      arenaSize: 65,
      walls: [
        // Base perimeter inner walls
        { x: -15, z: -15, w: 20, d: 0.5 },
        { x: 15, z: 15, w: 20, d: 0.5 },
        { x: -15, z: 15, w: 0.5, d: 20 },
        { x: 15, z: -15, w: 0.5, d: 20 },
        // Bunker walls
        { x: 0, z: -22, w: 8, d: 0.5, h: 3 },
        { x: -4, z: -22, w: 0.5, d: 6, h: 3 },
        { x: 4, z: -22, w: 0.5, d: 6, h: 3 },
        // Outpost
        { x: 0, z: 22, w: 10, d: 0.5 },
        { x: -5, z: 22, w: 0.5, d: 8 },
        { x: 5, z: 22, w: 0.5, d: 8 },
        // Connecting tunnels
        { x: -25, z: 0, w: 0.5, d: 14 },
        { x: 25, z: 0, w: 0.5, d: 14 },
      ],
      crates: [
        { x: -8, z: -8, s: 2 },
        { x: 8, z: 8, s: 2 },
        { x: -8, z: 8, s: 1.8 },
        { x: 8, z: -8, s: 1.8 },
        { x: -22, z: -22, s: 2.2 },
        { x: 22, z: 22, s: 2.2 },
        { x: -22, z: 22, s: 1.5 },
        { x: 22, z: -22, s: 1.5 },
        { x: 0, z: 0, s: 2 },
        { x: -28, z: 0, s: 1.8 },
        { x: 28, z: 0, s: 1.8 },
      ],
      platforms: [
        { x: 0, z: -22, w: 6, d: 4, h: 1.2 },
        { x: 0, z: 22, w: 6, d: 4, h: 1.2 },
        { x: -20, z: -20, w: 4, d: 4, h: 0.7 },
        { x: 20, z: 20, w: 4, d: 4, h: 0.7 },
      ],
    },
  },
  {
    name: "Assault Yard",
    data: {
      floorColor: 0x5a6a4a,
      skyColor: 0x7a8a6a,
      fogDensity: 0.014,
      wallColor: 0x4a5a3a,
      crateColor: 0x6b7b3b,
      arenaSize: 55,
      walls: [
        // Warehouse walls
        { x: -12, z: -10, w: 16, d: 0.5 },
        { x: -12, z: 10, w: 16, d: 0.5 },
        { x: -20, z: 0, w: 0.5, d: 20 },
        // Leave east side open for flanking
        // Barrier line
        { x: 10, z: -6, w: 0.5, d: 8 },
        { x: 10, z: 6, w: 0.5, d: 8 },
        // Sandbag positions
        { x: 0, z: -18, w: 6, d: 0.5, h: 2 },
        { x: 0, z: 18, w: 6, d: 0.5, h: 2 },
        // Flanking cover
        { x: -22, z: -20, w: 8, d: 0.5 },
        { x: 22, z: 20, w: 8, d: 0.5 },
        { x: -22, z: 20, w: 0.5, d: 8 },
        { x: 22, z: -20, w: 0.5, d: 8 },
      ],
      crates: [
        { x: -14, z: 0, s: 2 },
        { x: -14, z: -6, s: 1.5 },
        { x: -14, z: 6, s: 1.5 },
        { x: 14, z: 0, s: 2 },
        { x: 6, z: -14, s: 1.8 },
        { x: -6, z: 14, s: 1.8 },
        { x: 20, z: -10, s: 2.2 },
        { x: -20, z: 10, s: 2.2 },
        { x: 0, z: 0, s: 1.5 },
        { x: -8, z: -20, s: 1.5 },
        { x: 8, z: 20, s: 1.5 },
      ],
      platforms: [
        { x: -16, z: 0, w: 4, d: 8, h: 1.0 },
        { x: 16, z: 0, w: 3, d: 3, h: 1.4 },
        { x: 0, z: 0, w: 3, d: 3, h: 0.6 },
        { x: -22, z: -22, w: 3, d: 3, h: 0.8 },
        { x: 22, z: 22, w: 3, d: 3, h: 0.8 },
      ],
    },
  },
];

async function seed() {
  // First check if maps already exist
  const existing = await adminDb.query({ maps: {} });
  if (existing.maps.length > 0) {
    console.log(`Found ${existing.maps.length} existing maps. Deleting...`);
    const deleteTxs = existing.maps.map((m) =>
      adminDb.tx.maps[m.id].delete()
    );
    await adminDb.transact(deleteTxs);
    console.log("Deleted existing maps.");
  }

  console.log("Seeding 5 maps...");
  const txs = maps.map((m, i) =>
    adminDb.tx.maps[id()].create({
      name: m.name,
      mapData: JSON.stringify(m.data),
      createdAt: Date.now() + i,
    })
  );
  await adminDb.transact(txs);
  console.log("Done! Seeded maps:", maps.map((m) => m.name).join(", "));
}

seed();
