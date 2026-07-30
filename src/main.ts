/**
 * KEEP IT UP — entry point.
 *
 * Boots an IWSDK World with a WebXR **passthrough** (immersive-AR) session —
 * the only mode TWOT has. The goal, the three-point arc of pedestals and
 * five team-mates stand in your real room, and your controllers become
 * enormous rubber sports hands. We never draw a world of our own: your
 * room IS the venue. If the device can't do AR, IWSDK falls back to VR and
 * you get the same court against black.
 *
 * Run `npm run dev` and open the page: on a headset you'll get an "Enter AR"
 * offer; on desktop the IWSDK dev plugin provides a WebXR emulator
 * (WASD + mouse).
 */

import { SessionMode, World } from '@iwsdk/core';
import { buildArena } from './arena/arena.js';
import { setupEnvironment } from './arena/environment.js';
import { NetSystem } from './systems/NetSystem.js';
import { GameFlowSystem } from './systems/GameFlowSystem.js';
import { HandsSystem } from './systems/HandsSystem.js';
import { BotPlayersSystem } from './systems/BotPlayersSystem.js';
import { BallSystem } from './systems/BallSystem.js';
import { GoalSystem } from './systems/GoalSystem.js';
import { MenuSystem } from './systems/MenuSystem.js';
import { HudSystem } from './systems/HudSystem.js';
import { FXSystem } from './systems/FXSystem.js';
import { RemotePlayersSystem } from './systems/RemotePlayersSystem.js';

const container = document.getElementById('scene-container') as HTMLDivElement;

World.create(container, {
  // Offer an immersive-AR (passthrough) session as soon as the page is
  // interacted with — KEEP IT UP plays in your real back alley.
  xr: {
    sessionMode: SessionMode.ImmersiveAR,
    offer: 'always',
  },
  // You stand on your pedestal and slap: no locomotion, no grab system —
  // the ball is never held, only hit.
  features: {
    grabbing: false,
    locomotion: false,
    spatialUI: false,
  },
  render: {
    // We light the scene ourselves (see setupEnvironment) and let passthrough
    // provide the backdrop, so the default sky is off.
    defaultLighting: false,
    camera: { position: [0, 1.6, 0] },
  },
}).then((world) => {
  // Quest's default MAXIMUM fixed foveation (three's WebXRManager ships
  // `foveation = 1.0`) can show a head-locked dark boundary band on
  // high-contrast scenes — the dark board panes against a bright room are
  // exactly that. Full resolution first; if perf ever needs it back,
  // ~0.2 stays under the visible threshold (reported ≈0.34).
  world.renderer.xr.setFoveation(0);

  setupEnvironment(world);
  buildArena(world);

  // The network first — this frame's remote state lands before anyone
  // reads it (a no-op status check when solo). Then the referee, so the
  // whole frame shares one clock.
  world.registerSystem(NetSystem);
  world.registerSystem(GameFlowSystem);
  // Strikes (yours, then the bots'), then ball physics, then the goal's
  // verdict on wherever the ball ended up.
  world.registerSystem(HandsSystem);
  world.registerSystem(BotPlayersSystem);
  world.registerSystem(RemotePlayersSystem);
  world.registerSystem(BallSystem);
  world.registerSystem(GoalSystem);
  // Lobby, scoreboard, transient FX + fire particle pools.
  world.registerSystem(MenuSystem);
  world.registerSystem(HudSystem);
  world.registerSystem(FXSystem);

  // Dev-only handle so headless harness scripts can reach the live World
  // (stripped from production builds, where import.meta.env.DEV is false).
  if (import.meta.env.DEV) (globalThis as unknown as { __twotWorld: unknown }).__twotWorld = world;

  // eslint-disable-next-line no-console
  console.info('[TWOT] World ready — hands big, ball up.');
});
