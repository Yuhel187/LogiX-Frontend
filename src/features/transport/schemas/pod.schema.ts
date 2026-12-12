import { z } from "zod";

export const ALLOWED_POD_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_POD_FORMATS = ["jpg", "jpeg", "png", "webp"] as const;

export const DEFAULT_POD_MAX_BYTES = 5 * 1024 * 1024;

export const podPhotoViewSchema = z
  .object({
    publicId: z.string().min(1),
    url: z.string().url(),
    format: z.string().min(1),
    bytes: z.number().int().nonnegative().nullable(),
    width: z.number().int().positive().nullable(),
    height: z.number().int().positive().nullable(),
    capturedAt: z.string().nullable(),
  })
  .strict();

export const podPhotoInputSchema = z
  .object({
    publicId: z.string().trim().min(1).max(255),
    version: z.string().trim().min(1).max(40).optional(),
    format: z.enum(ALLOWED_POD_FORMATS),
    bytes: z.number().int().positive().max(20_971_520),
    width: z.number().int().positive().max(10_000).optional(),
    height: z.number().int().positive().max(10_000).optional(),
    capturedAt: z.string().datetime().optional(),
  })
  .strict();

export const podUploadSignatureInputSchema = z
  .object({
    action: z.enum(["DELIVER", "FAIL"]),
    requestId: z.uuid(),
    expectedTripVersion: z.number().int().positive().safe(),
    expectedStopVersion: z.number().int().positive().safe(),
    mimeType: z.enum(ALLOWED_POD_MIME_TYPES),
    fileSizeBytes: z.number().int().positive(),
  })
  .strict();

export const podUploadSignatureSchema = z
  .object({
    uploadUrl: z.string().url(),
    cloudName: z.string().min(1),
    apiKey: z.string().min(1),
    timestamp: z.number().int().positive(),
    signature: z.string().min(1),
    assetFolder: z.string().min(1),
    publicId: z.string().min(1),
    type: z.literal("authenticated"),
    overwrite: z.literal("true"),
    transformation: z.string().min(1),
    tags: z.string().min(1),
    context: z.string().min(1),
    maxBytes: z.number().int().positive(),
    allowedMimeTypes: z.array(z.string()),
  })
  .strict();

export type PodPhotoView = z.infer<typeof podPhotoViewSchema>;
export type PodPhotoInput = z.infer<typeof podPhotoInputSchema>;
export type PodUploadSignatureInput = z.infer<
  typeof podUploadSignatureInputSchema
>;
export type PodUploadSignature = z.infer<typeof podUploadSignatureSchema>;
