// Ideas para vender más con IA (Resumen del negocio). La llama la Action generateIdeas con la sesión de la dueña.
//   POST { businessId, period, label, days, from, to, prevFrom?, prevTo? } → { ok: true } | { error }
// Lee con la sesión de quien llama (RLS) y comprueba dueña, plan y límite con ai_ideas_quota. Solo guarda con la
// clave de servicio (save_ai_ideas), que vuelve a contar el límite. El modelo no escribe enlaces: ver lib.ts.
// Es un agente: el modelo pide datos con herramientas (lib.ts › TOOLS, hasta MAX_ROUNDS vueltas) y después escribe
// las ideas en una llamada aparte con salida estructurada, porque Groq no combina herramientas con json_schema.
// Modelo: gpt-oss-120b en Groq, con su plan gratis (sin tarjeta; al pasar el límite responde 429, no cobra).
// shortcut: plan gratis de Groq (límites por organización); al haber ingresos, volver a Claude (Haiku 5.5 u Opus 5.5).
import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { checkIdeas, INVESTIGATE, Refs, runTool, SCHEMA, STARTING_TOOLS, type Step, stepLabel, TOOLS, type ToolContext, WRITE } from "./lib.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const GROQ_KEY = Deno.env.get("GROQ_API_KEY")!;
// Groq mide el límite por modelo: investigar (varias llamadas) y escribir van en modelos distintos para no gastar
// el mismo cupo. El chico elige herramientas; el grande escribe.
const TOOLS_MODEL = "openai/gpt-oss-20b";
const MODEL = "openai/gpt-oss-120b";
const MAX_ROUNDS = 3;
// Plan gratis de Groq: 8.000 tokens por minuto por modelo y organización (cabeceras x-ratelimit-*). Antes de cada
// llamada, si a ese modelo le quedan menos de NEED tokens, espera a que se renueven (hasta MAX_WAIT_MS).
// shortcut: un pedido a la vez entra cómodo; varios a la vez se turnan o reciben «La IA está ocupada…». Con un plan
// pago, sacar la espera.
const NEED = 4000;
const MAX_WAIT_MS = 30_000;
const budgets = new Map<string, { remaining: number; resetAt: number }>();
const seconds = (v: string | null) => {
  const m = v?.match(/^(?:(\d+)m)?([\d.]+)s$/);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : 0;
};

class Busy extends Error {}
type Message = Record<string, unknown>;
interface Completion {
  model?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  choices?: { finish_reason?: string; message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments?: string } }[] } }[];
}

/** Una llamada a Groq. Con 429 espera lo que pide retry-after (hasta 20 s) y reintenta una vez; si no, Busy. */
async function groq(model: string, body: Record<string, unknown>, retried = false): Promise<Completion> {
  const budget = budgets.get(model);
  const wait = budget && budget.remaining < NEED ? budget.resetAt - Date.now() : 0;
  if (wait > MAX_WAIT_MS) throw new Busy();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${GROQ_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model, ...body }),
  });
  budgets.set(model, {
    remaining: Number(res.headers.get("x-ratelimit-remaining-tokens") ?? Infinity),
    resetAt: Date.now() + seconds(res.headers.get("x-ratelimit-reset-tokens")) * 1000,
  });
  if (res.status === 429) {
    const wait = Number(res.headers.get("retry-after") ?? "60");
    if (retried || !(wait <= 20)) throw new Busy();
    await new Promise((r) => setTimeout(r, wait * 1000));
    return groq(model, body, true);
  }
  if (!res.ok) {
    const text = await res.text();
    // tool_use_failed: el modelo armó mal una llamada a herramienta; otra pasada suele salir bien.
    if (res.status === 400 && text.includes("tool_use_failed") && !retried) return groq(model, body, true);
    // json_validate_failed: el modelo gastó los tokens razonando y no escribió el JSON; otra pasada razonando menos.
    if (res.status === 400 && text.includes("json_validate_failed") && !retried) return groq(model, { ...body, reasoning_effort: "low" }, true);
    throw new Error(`groq ${res.status}: ${text.slice(0, 300)}`);
  }
  return (await res.json()) as Completion;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

interface Body {
  businessId: string;
  period: string;
  label: string;
  days: number | null;
  from: string;
  to: string;
  prevFrom?: string;
  prevTo?: string;
}

function parse(raw: unknown): Body | null {
  const b = raw as Partial<Body> | null;
  if (!b || typeof b.businessId !== "string" || !UUID.test(b.businessId)) return null;
  if (typeof b.period !== "string" || b.period.length > 10 || typeof b.label !== "string" || b.label.length > 40) return null;
  if (!DATE.test(b.from ?? "") || !DATE.test(b.to ?? "")) return null;
  if ((b.prevFrom || b.prevTo) && !(DATE.test(b.prevFrom ?? "") && DATE.test(b.prevTo ?? ""))) return null;
  return { ...b, days: typeof b.days === "number" ? b.days : null } as Body;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("authorization");
  if (!auth) return json({ error: "Tu sesión terminó. Vuelve a entrar." }, 401);
  const body = parse(await req.json().catch(() => null));
  if (!body) return json({ error: "Pedido inválido." }, 400);

  // Todo lo que se lee pasa por la RLS de quien llama.
  const sb = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data: user } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!user.user) return json({ error: "Tu sesión terminó. Vuelve a entrar." }, 401);

  const quota = await sb.rpc("ai_ideas_quota", { p_business: body.businessId });
  if (quota.error) return json({ error: quota.error.message }, 403);
  if (!quota.data) return json({ error: "Ya pediste 3 ideas hoy. Vuelve mañana." }, 429);

  try {
    const stats = (from: string, to: string) => sb.rpc("business_stats", { p_business: body.businessId, p_from: from, p_to: to });
    const [business, branches, promos, now, before] = await Promise.all([
      sb.from("businesses").select("name, kind").eq("id", body.businessId).single(),
      sb.from("branches").select("id, name").eq("business_id", body.businessId).order("created_at"),
      sb.from("promotions").select("name, kind, ends_on").eq("business_id", body.businessId).eq("active", true),
      stats(body.from, body.to),
      body.prevFrom && body.prevTo ? stats(body.prevFrom, body.prevTo) : undefined,
    ]);
    for (const r of [business, branches, promos, now, before]) if (r?.error) throw r.error;

    const previousTotal = before
      ? ((before.data as { branches?: { revenue: number }[] })?.branches ?? []).reduce((n, b) => n + Number(b.revenue ?? 0), 0)
      : null;
    const ctx: ToolContext = {
      business: business.data!,
      branches: branches.data ?? [],
      stats: (now.data ?? {}) as Record<string, unknown>,
      previousTotal,
      period: { label: body.label, days: body.days },
      promotions: (promos.data ?? []).filter((p) => !p.ends_on || p.ends_on >= body.to).map((p) => ({ name: p.name, kind: p.kind })),
      query: async (fn, args) => {
        const { data, error } = await sb.rpc(fn, { p_business: body.businessId, p_from: body.from, p_to: body.to, ...args });
        if (error) throw error;
        return data;
      },
    };
    const known = new Refs(ctx.branches);
    // Cada paso se avisa en vivo a quien pidió (canal privado «ideas:<uid>»); si el aviso falla, se sigue igual.
    const tell = (label: string) => admin.rpc("ai_ideas_step", { p_user: user.user!.id, p_label: label }).then(() => {}, () => {});

    // 1. Investiga: parte de los datos de siempre y pide herramientas hasta tener suficiente (o acabar las vueltas).
    const steps: Step[] = [];
    const findings: { herramienta: string; argumentos: Record<string, unknown>; resultado: unknown }[] = [];
    for (const tool of STARTING_TOOLS) {
      const { args, result } = await runTool(tool, "{}", ctx, known);
      findings.push({ herramienta: tool, argumentos: args, resultado: result });
      steps.push({ tool, label: stepLabel(tool, args, ctx, known) });
      await tell(steps.at(-1)!.label);
    }
    const messages: Message[] = [
      { role: "system", content: INVESTIGATE },
      {
        role: "user",
        content: `Busca ideas para «${ctx.business.name}» con sus datos de ${body.label}. Datos de partida:\n${JSON.stringify(findings)}\n\nInvestiga con las herramientas antes de proponer.`,
      },
    ];
    const usage = { prompt: 0, completion: 0, calls: 0 };
    const count = (c: Completion) => {
      console.log(JSON.stringify({ level: "info", source: "ideas", call: usage.calls + 1, usage: c.usage }));
      usage.prompt += c.usage?.prompt_tokens ?? 0;
      usage.completion += c.usage?.completion_tokens ?? 0;
      usage.calls++;
    };
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const out = await groq(TOOLS_MODEL, { messages, tools: TOOLS, tool_choice: "auto", temperature: 0.3, reasoning_effort: "low", max_completion_tokens: 600 });
      count(out);
      const calls = out.choices?.[0]?.message?.tool_calls ?? [];
      if (!calls.length) break;
      messages.push({ role: "assistant", content: out.choices?.[0]?.message?.content ?? "", tool_calls: calls });
      for (const call of calls) {
        const { args, result } = await runTool(call.function.name, call.function.arguments, ctx, known);
        if (!(result && typeof result === "object" && "error" in result)) {
          const label = stepLabel(call.function.name, args, ctx, known);
          if (!steps.some((st) => st.label === label)) {
            steps.push({ tool: call.function.name, label });
            await tell(label);
          }
        }
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
        findings.push({ herramienta: call.function.name, argumentos: args, resultado: result });
      }
    }

    await tell("Escribiendo las ideas");
    // 2. Escribe: lo que encontró va como datos en una conversación nueva (con el historial de llamadas, el modelo
    // intenta seguir consultando y Groq responde 400 «tool_use_failed»).
    const out = await groq(MODEL, {
      messages: [
        { role: "system", content: WRITE },
        {
          role: "user",
          content: `Ya investigaste «${ctx.business.name}» (${body.label}). Esto encontraste con tus herramientas:\n${JSON.stringify(findings)}\n\nCon esto, escribe de 3 a 5 ideas. No hay más consultas.`,
        },
      ],
      reasoning_effort: "medium",
      max_completion_tokens: 3000,
      response_format: { type: "json_schema", json_schema: { name: "ideas", strict: true, schema: SCHEMA } } });
    count(out);
    console.log(JSON.stringify({ level: "info", source: "ideas", business: body.businessId, tools: steps.map((st) => st.tool), usage }));
    const choice = out.choices?.[0];
    if (choice?.finish_reason !== "stop" || !choice.message?.content) throw new Error(`finish_reason ${choice?.finish_reason}`);
    const ideas = checkIdeas(JSON.parse(choice.message.content), known);
    if (!ideas.length) throw new Error("ninguna idea pasó la revisión");

    const saved = await admin.rpc("save_ai_ideas", {
      p_business: body.businessId,
      p_period: body.period,
      p_ideas: ideas,
      p_model: out.model ?? MODEL,
      p_by: user.user.id,
      p_steps: steps,
    });
    if (saved.error) return json({ error: saved.error.message }, 429);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Busy) return json({ error: "La IA está ocupada en este momento. Prueba de nuevo en un minuto." }, 503);
    console.error(JSON.stringify({ level: "error", source: "ideas", business: body.businessId, message: String(e) }));
    return json({ error: "No pudimos generar ideas. Prueba de nuevo en un rato." }, 502);
  }
});
