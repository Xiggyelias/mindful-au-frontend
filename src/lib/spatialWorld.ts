/**
 * Single source of truth for the Heart-to-Heart Meadow's coordinate space.
 *
 * The renderer (SpatialMeadow), the audio graph (SpatialAudioManager) and the proximity
 * HUD all read these. Keeping them in one place is what makes the meadow spatially
 * coherent: before this existed the gramophone was drawn at y=190 but sounded from y=220,
 * and the audio manager's default hearing radius (650) disagreed with the radius the UI
 * drew (160), so "walk closer to hear" did not actually change anything.
 */

/** Virtual meadow dimensions. All participant coordinates are in these units. */
export const WORLD_WIDTH = 1000;
export const WORLD_HEIGHT = 650;

/** Walkable bounds, inset so avatars and name pills stay fully on screen. */
export const WORLD_BOUNDS = {
  minX: 100,
  maxX: WORLD_WIDTH - 100,
  minY: 60,
  maxY: WORLD_HEIGHT - 60,
} as const;

/** Calibrated natural spatial hearing radius. */
export const SPATIAL_HEARING_RADIUS = 160;

/** Where the Zen Radio gramophone stands — drawn here and heard from here. */
export const MEADOW_SPEAKER_POS = { x: 340, y: 190 } as const;

/** Clamp a point into the walkable meadow. */
export const clampToWorld = (x: number, y: number): { x: number; y: number } => ({
  x: Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX, x)),
  y: Math.max(WORLD_BOUNDS.minY, Math.min(WORLD_BOUNDS.maxY, y)),
});
