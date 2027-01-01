import { z } from "zod";
const point = z.tuple([
  z.number().finite().min(-100).max(100),
  z.number().finite().min(-100).max(100),
  z.number().finite().min(-100).max(100),
  z.number().int().min(0).max(255),
  z.number().int().min(0).max(255),
  z.number().int().min(0).max(255),
]);
const place = z.array(z.number().finite().min(-100).max(100)).length(3);
/** A starting camera. The reconstruction script also writes it as view.json. */
export const poseSchema = z.object({
  camera: place,
  target: place,
  orbit: z.number().finite().min(0.05).max(Math.PI).optional(),
});
export const pointSceneSchema = z.object({
  format: z.literal("afterimage-points-v1"),
  title: z.string().max(120),
  method: z.string().max(200),
  registeredImages: z.number().int().min(2).max(100),
  inputImages: z.number().int().min(2).max(100),
  points: z.array(point).min(1).max(250000),
  limitations: z.string().max(500),
  startView: poseSchema.optional(),
});
