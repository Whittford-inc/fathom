#!/usr/bin/env node
/* Grow Fathom's accepted answers with a local Ollama model.
 *   node tools/ollama-expand.mjs --model llama3.1:8b --cat christmas
 * Options: --cat <name|all>  --max-existing <n>  --limit <n>  --rounds <n>  --url <address>  --redo
 * Writes bank_ollama_answers.js after every prompt, so you can stop and restart at any time.
 * A prompt that fails or is refused is skipped and logged; the run carries on.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "bank_ollama_answers.js"), PROG = path.join(ROOT, "tools", ".ollama-progress.json");
const CATS = ["general", "medical", "ent", "cyber", "christmas", "summer", "jurassic", "afterdark", "all"];
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : (process.argv[i + 1] ?? d); };
const model = arg("model"), cat = arg("cat", "all"), redo = process.argv.includes("--redo");
const num = (n, d) => { const v = Number(arg(n, d)); if (!(v > 0)) { console.error("--" + n + " must be a positive number"); process.exit(1); } return v; };
const maxExisting = num("max-existing", Infinity), limit = num("limit", Infinity), rounds = num("rounds", 2);
const url = arg("url", "http://localhost:11434").replace(/\/+$/, "");
if (!model) { console.error("Choose a model, e.g. --model llama3.1:8b  (see: ollama list)"); process.exit(1); }
if (!CATS.includes(cat)) { console.error("--cat must be one of: " + CATS.join(", ")); process.exit(1); }

/* Load the real game logic so duplicates are judged by the game's own matcher. */
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const w = { console }; w.window = w; const ctx = vm.createContext(w);
for (const m of html.matchAll(/<script src="((?:bank_|assets\/ext\/pack)[^"]+)"/g)) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, m[1]), "utf8"), ctx, { filename: m[1] });
}
vm.runInContext(html.slice(html.indexOf("const BANK=["), html.indexOf("//LOGIC-END")) + ";window.X={PROMPTS,norm}", ctx);
const { PROMPTS, norm } = w.X;
const more = { ...(w.OLLAMA_MORE || {}) };
let done = {}; try { done = JSON.parse(fs.readFileSync(PROG, "utf8")); } catch {}

async function chat(system, user, field, itemSchema, temperature) {
  const schema = { type: "object", properties: { [field]: { type: "array", items: itemSchema } }, required: [field] };
  const body = { model, stream: false, format: schema, think: false, keep_alive: "15m", options: { temperature, num_ctx: 8192, num_predict: 4096 }, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
  const send = () => fetch(url + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) });
  let r = await send();
  if (r.status === 400) { delete body.think; r = await send(); }
  if (!r.ok) throw new Error("HTTP " + r.status + " " + (await r.text()).slice(0, 200));
  const t = (await r.json()).message.content.replace(/<think>[\s\S]*?<\/think>/g, "");
  const list = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1))[field];
  return Array.isArray(list) ? list : [];
}
const clean = s => String(s ?? "").replace(/[;:|]/g, " ").replace(/\s+/g, " ").trim();

function write() {
  for (const [f, text] of [[OUT, "/* Answers added by tools/ollama-expand.mjs. Review before publishing. */\nwindow.OLLAMA_MORE=" + JSON.stringify(more, null, 1) + ";\n"], [PROG, JSON.stringify(done)]]) {
    fs.writeFileSync(f + ".tmp", text); fs.renameSync(f + ".tmp", f);
  }
}

try { const r = await fetch(url + "/api/tags"); if (!r.ok) throw 0; }
catch { console.error("Can't reach Ollama at " + url + ". Is it running?"); process.exit(1); }

const todo = PROMPTS.filter(p => (cat === "all" || p.cat === cat) && p.answers.length <= maxExisting && (redo || !done[p.q])).slice(0, limit);
console.log(todo.length + " prompts to expand with " + model);
let total = 0, skipped = 0;
for (const [i, p] of todo.entries()) {
  try {
    const have = new Set(p.index.keys()), known = p.answers.map(a => a.name), fresh = [];
    for (let r = 0; r < rounds; r++) {
      const shown = [...known.slice(-250), ...fresh];
      const got = await chat(
        "You extend the accepted-answer list of a trivia game. Give only real, factually correct answers that fit the prompt exactly. No commentary. If the list is already complete, return an empty list.",
        "Prompt: " + p.q + "\nAlready accepted: " + shown.join("; ") + "\nList up to 60 more correct answers that are not already accepted.", "answers", { type: "string" }, 0.4);
      let n = 0;
      for (const x of got) {
        const name = clean(x), k = norm(name);
        if (!k || name.length > 60 || have.has(k) || have.has(k.replace(/s$/, "")) || have.has(k + "s")) continue;
        have.add(k); fresh.push(name); n++;
      }
      if (!n) break;
    }
    /* Second pass: the model re-checks its own list by number and drops anything doubtful. */
    const kept = [];
    for (let s = 0; s < fresh.length; s += 30) {
      const batch = fresh.slice(s, s + 30);
      const ok = new Set((await chat(
        "You are a strict fact checker. Return the numbers of the answers that are definitely real and definitely correct for the prompt. Leave out anything doubtful, invented or off-topic.",
        "Prompt: " + p.q + "\n" + batch.map((a, j) => j + 1 + ". " + a).join("\n"), "correct", { type: "integer" }, 0)).map(Number));
      kept.push(...batch.filter((_, j) => ok.has(j + 1)));
    }
    if (kept.length) {
      const add = kept.map((a, j) => a + ":" + Math.max(1, Math.round(14 - 13 * j / Math.max(1, kept.length - 1)))).join(";");
      more[p.q] = more[p.q] ? more[p.q] + ";" + add : add;
    }
    done[p.q] = kept.length; total += kept.length; write();
    console.log(`[${i + 1}/${todo.length}] +${kept.length} (rejected ${fresh.length - kept.length})  ${p.q}`);
  } catch (e) {
    skipped++; console.log(`[${i + 1}/${todo.length}] skipped: ${e.message}  ${p.q}`);
  }
}
console.log(`Done. ${total} answers added, ${skipped} prompts skipped. Review bank_ollama_answers.js before you publish it.`);
