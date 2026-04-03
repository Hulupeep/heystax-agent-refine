import { createHmac, timingSafeEqual } from "node:crypto";

function parseSignatureHeader(header: string | null): { timestamp: string; signature: string } | null {
  if (!header) return null;
  const parts = header.split(",").map((part) => part.trim());
  const timestamp = parts.find((part) => part.startsWith("t="))?.slice(2) ?? "";
  const versionPart = parts.find((part) => /^v\d+=/.test(part)) ?? "";
  const signature = versionPart.split("=")[1] ?? "";
  if (!timestamp || !signature) return null;
  return { timestamp, signature };
}

export function verifyHookTunnelSignature(input: {
  secret: string;
  header: string | null;
  deliveryId: string | null;
  body: string;
}) {
  const parsed = parseSignatureHeader(input.header);
  if (!parsed || !input.deliveryId) return false;
  const expected = createHmac("sha256", input.secret)
    .update(`${parsed.timestamp}.${input.deliveryId}.${input.body}`)
    .digest("hex");

  const left = Buffer.from(parsed.signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

