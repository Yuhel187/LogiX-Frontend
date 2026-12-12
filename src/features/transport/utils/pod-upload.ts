import {
  ALLOWED_POD_FORMATS,
  ALLOWED_POD_MIME_TYPES,
  DEFAULT_POD_MAX_BYTES,
  podPhotoInputSchema,
  type PodPhotoInput,
  type PodUploadSignature,
} from "../schemas/pod.schema";

export type PodFileValidationError = "UNSUPPORTED_TYPE" | "FILE_TOO_LARGE";

export function validatePodFile(
  file: Pick<File, "type" | "size">,
  maxBytes = DEFAULT_POD_MAX_BYTES
): PodFileValidationError | null {
  if (
    !ALLOWED_POD_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_POD_MIME_TYPES)[number]
    )
  ) {
    return "UNSUPPORTED_TYPE";
  }
  if (file.size <= 0 || file.size > maxBytes) {
    return "FILE_TOO_LARGE";
  }
  return null;
}

export function formatPodFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeFormat(raw: unknown): (typeof ALLOWED_POD_FORMATS)[number] {
  const lower = typeof raw === "string" ? raw.toLowerCase() : "jpg";
  if (
    ALLOWED_POD_FORMATS.includes(
      lower as (typeof ALLOWED_POD_FORMATS)[number]
    )
  ) {
    return lower as (typeof ALLOWED_POD_FORMATS)[number];
  }
  return "jpg";
}

/**
 * Uploads a POD image file directly from the browser to Cloudinary using
 * server-signed parameters (never exposing Cloudinary API secrets to the client).
 */
export async function uploadPodPhotoToCloudinary(
  file: File,
  signature: PodUploadSignature,
  signal?: AbortSignal
): Promise<PodPhotoInput> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signature.apiKey);
  formData.append("timestamp", String(signature.timestamp));
  formData.append("signature", signature.signature);
  formData.append("asset_folder", signature.assetFolder);
  formData.append("public_id", signature.publicId);
  formData.append("type", signature.type);
  formData.append("overwrite", signature.overwrite);
  formData.append("transformation", signature.transformation);
  formData.append("tags", signature.tags);
  formData.append("context", signature.context);

  const response = await fetch(signature.uploadUrl, {
    method: "POST",
    body: formData,
    signal,
  });

  if (!response.ok) {
    throw new Error(`Cloudinary upload failed (${response.status})`);
  }

  const raw = (await response.json()) as Record<string, unknown>;
  const publicId =
    typeof raw.public_id === "string" ? raw.public_id : signature.publicId;
  const version =
    raw.version !== undefined && raw.version !== null
      ? String(raw.version)
      : undefined;
  const bytes =
    typeof raw.bytes === "number" && raw.bytes > 0 ? raw.bytes : file.size;
  const width =
    typeof raw.width === "number" && raw.width > 0 ? raw.width : undefined;
  const height =
    typeof raw.height === "number" && raw.height > 0 ? raw.height : undefined;

  return podPhotoInputSchema.parse({
    publicId,
    ...(version ? { version } : {}),
    format: normalizeFormat(raw.format),
    bytes,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    capturedAt: new Date().toISOString(),
  });
}
