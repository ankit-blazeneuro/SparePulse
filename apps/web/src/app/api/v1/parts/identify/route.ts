import { requireAuth } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import {
  badRequest,
  handleApiError,
  jsonOk,
  parseJsonBody,
  serviceUnavailable,
} from "@/lib/server/http";

interface IdentifyInput {
  imageUrl?: string;
}

export async function POST(req: Request) {
  try {
    requireAuth(req, ["factory", "admin"]);
    const body = await parseJsonBody<IdentifyInput>(req);
    const imageUrl = (body.imageUrl ?? "").trim();

    if (!imageUrl.startsWith("https://")) {
      throw badRequest(
        "invalid_image_url",
        "An HTTPS image URL is required for part identification.",
      );
    }

    const cfg = getServerConfig();
    if (cfg.visionProvider !== "openai" || !cfg.openAiApiKey) {
      throw serviceUnavailable(
        "vision_not_configured",
        "AI Vision provider is not configured. Enter the part number manually.",
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    let resp: Response;
    try {
      resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${cfg.openAiApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You inspect industrial spare part photos and extract visible part numbers, manufacturer markings, and component names. Respond strictly in JSON with keys: partNumber (string), partName (string), manufacturer (string), visibleMarkings (string array), confidence (number 0..1).",
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Extract visible industrial spare part number, manufacturer, and component name from this image.",
                },
                {
                  type: "image_url",
                  image_url: { url: imageUrl },
                },
              ],
            },
          ],
        }),
      });
    } catch {
      throw serviceUnavailable(
        "vision_failed",
        "Could not extract part markings from photograph. Please enter details manually.",
      );
    } finally {
      clearTimeout(timer);
    }

    if (!resp.ok) {
      throw serviceUnavailable(
        "vision_failed",
        "Could not extract part markings from photograph. Please enter details manually.",
      );
    }

    const parsed = (await resp.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
    } | null;
    const content = parsed?.choices?.[0]?.message?.content;
    if (!content) {
      throw serviceUnavailable(
        "vision_failed",
        "Could not extract part markings from photograph. Please enter details manually.",
      );
    }

    let candidate: Record<string, unknown>;
    try {
      candidate = JSON.parse(content) as Record<string, unknown>;
    } catch {
      throw serviceUnavailable(
        "vision_failed",
        "Could not extract part markings from photograph. Please enter details manually.",
      );
    }

    return jsonOk({
      candidate: {
        partNumber: String(candidate.partNumber ?? ""),
        partName: String(candidate.partName ?? ""),
        manufacturer: String(candidate.manufacturer ?? ""),
        visibleMarkings: Array.isArray(candidate.visibleMarkings)
          ? candidate.visibleMarkings.map(String)
          : [],
        confidence:
          typeof candidate.confidence === "number" ? candidate.confidence : 0,
        requiresUserConfirmation: true,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
