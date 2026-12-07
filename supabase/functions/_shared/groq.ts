// Cliente de Groq (API compatible con OpenAI) para las Edge Functions, con modelos de respaldo.
// Plan gratis: cada modelo tiene su propio cupo (8.000 tokens por minuto y 1.000 pedidos por día, según las
// cabeceras x-ratelimit-*). Si a un modelo le falta cupo, está caído o Groq lo retiró, se pasa al siguiente de la
// lista; solo si ninguno puede, Busy («La IA está ocupada…»).
// shortcut: el cupo se recuerda por instancia de la función (no entre instancias); con un plan pago, sobra.

const KEY = Deno.env.get("GROQ_API_KEY");
const MAX_WAIT_MS = 20_000;

export class Busy extends Error {}

export type Message = Record<string, unknown>;
export interface ToolCall {
  id: string;
  function: { name: string; arguments?: string };
}
export interface Completion {
  model?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  choices?: { finish_reason?: string; message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
}

const budgets = new Map<string, { remaining: number; resetAt: number }>();
const seconds = (v: string | null) => {
  const m = v?.match(/^(?:(\d+)m)?([\d.]+)s$/);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : 0;
};
/** Milisegundos hasta que el modelo tenga `need` tokens (0 = ya los tiene o no se sabe). */
const waitFor = (model: string, need: number) => {
  const b = budgets.get(model);
  return b && b.remaining < need ? Math.max(0, b.resetAt - Date.now()) : 0;
};

/**
 * Una llamada a chat/completions. Prueba `models` en orden: primero los que tienen cupo ahora, después los que lo
 * recuperan antes (esperando hasta MAX_WAIT_MS). `need`: tokens que se calcula que gasta la llamada.
 */
export async function groq(models: string[], body: Record<string, unknown>, need = 4000): Promise<Completion> {
  if (!KEY) throw new Error("falta GROQ_API_KEY");
  const order = [...models].sort((a, b) => waitFor(a, need) - waitFor(b, need));
  for (const model of order) {
    const wait = waitFor(model, need);
    if (wait > MAX_WAIT_MS) break;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const out = await once(model, body);
    if (out) return out;
  }
  throw new Busy();
}

/** null = este modelo no puede ahora (sin cupo, caído o retirado): probar el siguiente. */
async function once(model: string, body: Record<string, unknown>, retried = false): Promise<Completion | null> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ ...body, model }),
  });
  const remaining = res.headers.get("x-ratelimit-remaining-tokens");
  if (remaining !== null) {
    budgets.set(model, { remaining: Number(remaining), resetAt: Date.now() + seconds(res.headers.get("x-ratelimit-reset-tokens")) * 1000 });
  }
  if (res.ok) return (await res.json()) as Completion;

  const text = await res.text();
  // Un modelo que no puede queda apartado un rato (ms), así los pedidos siguientes no gastan una llamada en él.
  const skip = (why: string, ms: number) => {
    budgets.set(model, { remaining: 0, resetAt: Date.now() + ms });
    console.warn(JSON.stringify({ level: "warn", source: "groq", model, status: res.status, why }));
    return null;
  };
  if (res.status === 429) {
    // Sin cupo hasta retry-after: el próximo pedido empieza por otro modelo.
    return skip("sin cupo", Number(res.headers.get("retry-after") ?? "60") * 1000);
  }
  if (res.status >= 500) return skip("caído", 30_000);
  if (/model_not_found|model_decommissioned|does not exist/.test(text)) return skip("retirado", 3_600_000);
  if (res.status === 400 && !retried) {
    // El modelo armó mal una llamada a herramienta, o gastó los tokens razonando y no escribió el JSON: otra
    // pasada (razonando menos) suele salir bien.
    if (text.includes("tool_use_failed")) return once(model, body, true);
    if (text.includes("json_validate_failed")) return once(model, { ...body, reasoning_effort: "low" }, true);
  }
  throw new Error(`groq ${model} ${res.status}: ${text.slice(0, 300)}`);
}
