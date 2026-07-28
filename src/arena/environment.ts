/**
 * The look foundation for passthrough KEEP IT UP.
 *
 * In an immersive-AR session the player's real room IS the court, so we do
 * NOT draw a sky dome or a big floor — those would paint over the passthrough
 * feed. We keep neutral tone mapping plus a night-city image-based light:
 * cold neon-blue glow above, a sodium-lamp bounce below, so the rubber hands
 * and the ball read like they're standing under a streetlight even in your
 * living room. If the device can't do AR, IWSDK falls back to a VR session
 * and we paint the night behind everything.
 */

import { Color, IBLGradient, type World } from '@iwsdk/core';
import { PALETTE } from '../config.js';

/** hex → [r,g,b,a] in 0..1 for Types.Color component fields. */
function rgba(hex: number, a = 1): [number, number, number, number] {
  const c = new Color(hex);
  return [c.r, c.g, c.b, a];
}

export function setupEnvironment(world: World): void {
  world.renderer.toneMappingExposure = 1.0;

  // Transparent backdrop so the AR passthrough feed shows through.
  world.scene.background = null;
  world.renderer.setClearColor(new Color(PALETTE.aquaDeep), 0);

  // Cold city glow above, sodium bounce below — lighting only, never a
  // visible dome. Brighter than the night sky itself: the game must stay
  // readable, the grit comes from the colour temperature split.
  const env = world.createTransformEntity(undefined, { persistent: true });
  env.addComponent(IBLGradient, {
    sky: rgba(0x9db8e8),
    equator: rgba(0x8fa3b8),
    ground: rgba(0x8a6a3c),
    intensity: 1.0,
  });
}
