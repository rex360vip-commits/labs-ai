import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("a geração exige os quatro campos usados pela aplicação", async () => {
  const api = await read("../api/generate.js");
  for (const field of ["script", "scenes", "caption", "image_prompts"]) {
    assert.ok(api.includes(field), `Campo ausente na geração: ${field}`);
  }
  assert.match(api, /responseMimeType:\s*"application\/json"/);
});

test("a geração orienta a IA a distinguir fatos de hipóteses", async () => {
  const api = await read("../api/generate.js");
  assert.match(api, /PRIORIDADE MÁXIMA: precisão factual/);
  assert.match(api, /hipótese/);
  assert.match(api, /Não invente fontes/);
  assert.match(api, /chuva de diamantes/);
});

test("o revisor confere quantidade prometida e itens realmente apresentados", async () => {
  const api = await read("../api/review.js");
  assert.match(api, /PROMESSA E QUANTIDADE/);
  assert.match(api, /conte os itens realmente apresentados/);
  assert.match(api, /Não invente curiosidades para completar uma lista/);
});

test("o revisor compara roteiro e cenas e audita as próprias correções", async () => {
  const api = await read("../api/review.js");
  assert.match(api, /Consistência entre roteiro e cenas/);
  assert.match(api, /AUDITORIA DAS PRÓPRIAS CORREÇÕES/);
  assert.match(api, /FIDELIDADE AO MATERIAL/);
  assert.match(api, /Não trate esta auditoria como checagem na web/);
});

test("a aplicação envia roteiro, cenas e duração para a revisão", async () => {
  const app = await read("../app.js");
  assert.match(app, /fetch\("\/api\/review"/);
  assert.match(app, /script:\s*data\.script/);
  assert.match(app, /scenes:\s*data\.scenes/);
  assert.match(app, /duration:\s*Number\(\$\("duration"\)\.value\)/);
});

test("as APIs rejeitam métodos diferentes de POST", async () => {
  const generate = await read("../api/generate.js");
  const review = await read("../api/review.js");
  assert.match(generate, /req\.method !== "POST"/);
  assert.match(review, /req\.method !== "POST"/);
});


test("o revisor consulta referências públicas e exige avaliação crítica das fontes", async () => {
  const api = await read("../api/review.js");
  assert.match(api, /pt\.wikipedia\.org\/w\/api\.php/);
  assert.match(api, /findPublicReferences/);
  assert.match(api, /A Wikipédia é apenas ponto de partida/);
  assert.match(api, /Não chame uma afirmação de confirmada só porque encontrou uma página relacionada/);
});


test("geração e revisão tentam o modelo alternativo em falhas HTTP transitórias", async () => {
  for (const path of ["../api/generate.js", "../api/review.js"]) {
    const api = await read(path);
    assert.match(api, /\[404, 408, 425, 429, 500, 502, 503, 504\]/);
    assert.match(api, /isRetryableNetworkError/);
    assert.match(api, /attempts: 2/);
    assert.match(api, /const fallback = await callModel\(fallbackModel\)/);
  }
});

test("fallback tem no máximo uma chamada alternativa e não repete erros não transitórios", async () => {
  for (const path of ["../api/generate.js", "../api/review.js"]) {
    const api = await read(path);
    assert.match(api, /if \(!isRetryableStatus\(first\.response\.status\)\) return \{ \.\.\.first, attempts: 1 \}/);
    assert.match(api, /if \(!isRetryableNetworkError\(error\)\) throw error/);
  }
});

test("interface explica que a alternativa é tentada automaticamente", async () => {
  const app = await read("../app.js");
  assert.match(app, /modelo alternativo/);
  assert.match(app, /Conectando à IA/);
});


test("o plano de vídeo exige 4 a 8 cenas e normaliza os tempos para a duração solicitada", async () => {
  const api = await read("../api/video-plan.js");
  assert.match(api, /plan\.scenes\.length<4\|\|plan\.scenes\.length>8/);
  assert.match(api, /Corrige tempos inconsistentes da IA/);
  assert.match(api, /cursor\+=durations\[index\]/);
  assert.match(api, /end_seconds:end/);
  assert.match(api, /timecode:stamp\(start\)/);
});
