// Bergamot (MPL-2.0). Bundle the worker scripts in the standalone page.
// Only these fixed binary URLs leave the device, never the translation input.
import workerCode from "@browsermt/bergamot-translator/worker/translator-worker.js?raw";
import glue from "@browsermt/bergamot-translator/worker/bergamot-translator-worker.js?raw";
import { packs } from "./packs.js";
const engine = [
  "https://cdn.jsdelivr.net/npm/@browsermt/bergamot-translator@0.4.9/worker/bergamot-translator-worker.wasm",
  "95a2b58dd6773bf1b3f345d71f9149928b9f75f4ec9c9064c0b3e42c298671b2",
];

async function binary([url, hash]) {
  let cache;
  try {
    cache = await caches.open("mnemos-bergamot-v1");
  } catch {}
  const cached = await cache?.match(url).catch(() => null);
  const response =
    cached ||
    (await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(120000),
    }));
  if (!response.ok) throw Error("Language pack unavailable");
  const bytes = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (
    Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("") !== hash
  ) {
    await cache?.delete(url);
    throw Error("Language pack checksum mismatch");
  }
  if (!cached) await cache?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}

async function create({ sourceLanguage: from, targetLanguage: to }) {
  const models = packs[from + to]
    ? [{ from, to }]
    : [
        { from, to: "en" },
        { from: "en", to },
      ];
  const urls = [];
  function blob(data, type = "text/javascript") {
    const url = URL.createObjectURL(new Blob([data], { type }));
    urls.push(url);
    return url;
  }
  let worker;
  function destroy() {
    worker?.terminate();
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
  // Calls are serialized so only one inference is in flight on mobile.
  function call(name, args, transfer = []) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("Translation timed out")),
        60000,
      );
      worker.onerror = () => {
        clearTimeout(timeout);
        reject(Error("Worker failed"));
      };
      worker.onmessage = ({ data }) => {
        clearTimeout(timeout);
        if (data.error) reject(Error(data.error.message));
        else resolve(data.result);
      };
      worker.postMessage({ id: 1, name, args }, transfer);
    });
  }
  try {
    const wasm = blob(await binary(engine), "application/wasm");
    const script = workerCode
      .replace(
        "new URL('./bergamot-translator-worker.wasm', self.location)",
        JSON.stringify(wasm),
      )
      .replace("'bergamot-translator-worker.js'", JSON.stringify(blob(glue)));
    worker = new Worker(blob(script));
    await call("initialize", [{}]);
    for (const pair of models) {
      const files = packs[pair.from + pair.to];
      const buffers = await Promise.all(
        [files.model, files.lex, files.vocab].map(binary),
      );
      const [model, shortlist, vocab] = buffers;
      await call(
        "loadTranslationModel",
        [pair, { model, shortlist, vocabs: [vocab] }],
        buffers,
      );
    }
    return {
      destroy,
      async translate(text) {
        const [output] = await call("translate", [
          { models, texts: [{ text, html: false, qualityScores: false }] },
        ]);
        const result = output.target.text.trim();
        if (!result) throw Error("Empty translation");
        return result;
      },
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
export const translator = { create };
