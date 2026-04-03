import type { HeyStaxComment, RefinePayload } from "./types.js";

type AgentAuthResponse = {
  ok: boolean;
  agent?: { id: string; name: string; type: string; scopes: string[] };
  authz?: { staxId: string | null; member: boolean };
  required_scopes?: string[];
  error?: string;
  code?: string;
};

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required env: ${name}`);
  }
  return value;
}

function baseUrl() {
  return requiredEnv("HEYSTAX_BASE_URL").replace(/\/+$/, "");
}

function token() {
  return requiredEnv("HEYSTAX_AGENT_TOKEN");
}

async function jsonRequest<T>(url: string, init: RequestInit): Promise<{ status: number; json: T }> {
  const response = await fetch(url, init);
  const json = (await response.json()) as T;
  return { status: response.status, json };
}

export async function verifyAgentScopes(staxId: string): Promise<AgentAuthResponse> {
  const url = new URL(`${baseUrl()}/api/agents/auth`);
  url.searchParams.append("staxId", staxId);
  url.searchParams.append("scope", "actions:read");
  url.searchParams.append("scope", "actions:comment");

  const response = await jsonRequest<AgentAuthResponse>(url.toString(), {
    method: "GET",
    headers: {
      authorization: `Bearer ${token()}`
    }
  });

  if (response.status !== 200 || !response.json.ok) {
    throw new Error(`Agent auth failed: ${response.json.code ?? response.json.error ?? response.status}`);
  }

  return response.json;
}

export async function listComments(actionId: string): Promise<HeyStaxComment[]> {
  const response = await jsonRequest<{
    ok: boolean;
    comments?: HeyStaxComment[];
    error?: string;
  }>(`${baseUrl()}/api/actions/${actionId}/comments`, {
    method: "GET",
    headers: {
      authorization: `Bearer ${token()}`
    }
  });

  if (response.status !== 200 || !response.json.ok) {
    throw new Error(`Comment read failed: ${response.json.error ?? response.status}`);
  }

  return response.json.comments ?? [];
}

export async function postComment(actionId: string, content: string, metadata: Record<string, unknown>) {
  const response = await jsonRequest<{
    ok: boolean;
    comment?: HeyStaxComment;
    error?: string;
  }>(`${baseUrl()}/api/actions/${actionId}/comments`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token()}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      content,
      metadata
    })
  });

  if (response.status !== 201 || !response.json.ok || !response.json.comment) {
    throw new Error(`Comment write failed: ${response.json.error ?? response.status}`);
  }

  return response.json.comment;
}

export function hasExistingCommentForDelivery(comments: HeyStaxComment[], deliveryId: string | null, eventId: string | null) {
  return comments.some((comment) => {
    const meta = comment.metadata ?? {};
    return (
      (deliveryId && meta.source_delivery_id === deliveryId) ||
      (eventId && meta.source_event_id === eventId)
    );
  });
}

export function extractContextIds(payload: RefinePayload) {
  return {
    staxId: payload.stax?.id ?? null,
    actionId: payload.action?.id ?? null
  };
}

