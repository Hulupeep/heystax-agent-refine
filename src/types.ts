export type RefinePayload = {
  event_id: string;
  event_type: string;
  occurred_at?: string;
  agent?: {
    id: string;
    name: string;
    handle?: string | null;
    slug?: string | null;
    mention?: string | null;
    kind?: string | null;
  };
  stax?: {
    id: string;
    name: string;
    description?: string | null;
    goals?: Array<{ content?: string; shape?: string; due_at?: string | null }>;
    metadata?: Record<string, unknown>;
    people?: Array<{
      id: string;
      role: string;
      name: string;
      handle?: string | null;
      notes?: string | null;
      email?: string | null;
      phone?: string | null;
    }>;
    dates?: Array<{
      id: string;
      title?: string | null;
      date_type?: string | null;
      starts_at?: string | null;
      ends_at?: string | null;
    }>;
  };
  action?: {
    id: string;
    content: string;
    created_at?: string | null;
    created_by?: string | null;
    assigned_to_handle?: string | null;
  } | null;
  trigger?: {
    type: string;
    source: string;
    mention?: string | null;
  } | null;
  trace?: {
    trace_id?: string | null;
    correlation_id?: string | null;
  } | null;
};

export type RefineScores = {
  verb_led: boolean;
  single_session: boolean;
  observable_done: boolean;
  context_sufficient: boolean;
  no_hidden_decisions: boolean;
};

export type RefineVerdict = {
  pass: boolean;
  scores: RefineScores;
  failedChecks: Array<keyof RefineScores>;
  suggestion: string | null;
  reasoning: string;
};

export type HeyStaxComment = {
  id: string;
  action_id: string;
  author_id: string;
  author_type: "human" | "agent";
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

