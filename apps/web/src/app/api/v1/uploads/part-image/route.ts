import crypto from "node:crypto";
import path from "node:path";
import { requireAuth } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { dbQueryOne } from "@/lib/server/db";
import {
  badRequest,
  handleApiError,
  internalError,
  jsonOk,
  serviceUnavailable,
} from "@/lib/server/http";

const MAX_IMAGE_UPLOAD_BYTES = 5 << 20; // 5 MB

function detectImageMime(
  buf: Buffer,
): { mime: string; ext: string } | null {
  if (
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: "image/png", ext: ".png" };
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: ".webp" };
  }
  return null;
}

function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 40);
  return cleaned || "photo";
}

export async function POST(req: Request) {
  try {
    const claims = requireAuth(req, ["factory", "admin"]);
    const cfg = getServerConfig();

    if (!cfg.blobReadWriteToken) {
      throw serviceUnavailable(
        "blob_not_configured",
        "Vercel Blob storage (BLOB_READ_WRITE_TOKEN) is not configured.",
      );
    }

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      throw badRequest(
        "invalid_multipart",
        "Multipart form exceeds 5 MB limit or is malformed.",
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw badRequest(
        "missing_file",
        "A part photograph file field is required.",
      );
    }

    if (file.size === 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
      throw badRequest(
        "invalid_file_size",
        "Image must be between 1 byte and 5 MB.",
      );
    }

    const data = Buffer.from(await file.arrayBuffer());
    if (data.length === 0 || data.length > MAX_IMAGE_UPLOAD_BYTES) {
      throw badRequest(
        "invalid_file_size",
        "Image must be between 1 byte and 5 MB.",
      );
    }

    const detected = detectImageMime(data);
    if (!detected) {
      throw badRequest(
        "unsupported_media_type",
        "Only JPEG, PNG, and WebP images are supported.",
      );
    }

    const parsedPath = path.parse(file.name || "part");
    const baseName =
      parsedPath.name && parsedPath.name !== "." ? parsedPath.name : "part";
    const pathname = `parts/${claims.sub}/${crypto.randomUUID()}-${sanitizeSlug(baseName)}${detected.ext}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    let resp: Response;
    try {
      resp = await fetch(`https://blob.vercel-storage.com/${pathname}`, {
        method: "PUT",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${cfg.blobReadWriteToken}`,
          "x-api-version": "7",
          "x-content-type": detected.mime,
          "x-add-random-suffix": "0",
        },
        body: data,
      });
    } catch {
      throw serviceUnavailable(
        "blob_upload_failed",
        "Failed to reach Vercel Blob storage.",
      );
    } finally {
      clearTimeout(timer);
    }

    if (!resp.ok) {
      throw serviceUnavailable(
        "blob_upload_rejected",
        "Vercel Blob rejected the upload.",
      );
    }

    const blobResp = (await resp.json().catch(() => null)) as {
      url?: string;
      pathname?: string;
    } | null;
    if (!blobResp?.url) {
      throw internalError("Invalid response from Vercel Blob storage.");
    }

    const uploadRow = await dbQueryOne<{ id: string }>(
      `INSERT INTO part_uploads (uploaded_by_user_id, blob_url, blob_pathname, content_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        claims.sub,
        blobResp.url,
        blobResp.pathname || pathname,
        detected.mime,
        data.length,
      ],
    );
    if (!uploadRow) {
      throw internalError("Failed to record upload metadata.");
    }

    return jsonOk(
      {
        upload: {
          id: uploadRow.id,
          url: blobResp.url,
          pathname: blobResp.pathname || pathname,
          contentType: detected.mime,
          sizeBytes: data.length,
        },
      },
      201,
    );
  } catch (err) {
    return handleApiError(err);
  }
}
