import assert from "node:assert/strict";
import { test } from "node:test";

const port = process.env.PORT || 3000;

function postTriage(body) {
  return fetch(`http://127.0.0.1:${port}/api/triage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(1000),
  });
}

for (const [scenario, body] of [
  ["пустая строка", JSON.stringify({ text: "" })],
  ["строка из пробелов", JSON.stringify({ text: "  " })],
  ["нет поля text", JSON.stringify({})],
  ["text равен null", JSON.stringify({ text: null })],
  ["text - число", JSON.stringify({ text: 42 })],
  ["text - логическое значение", JSON.stringify({ text: true })],
  ["text - объект", JSON.stringify({ text: {} })],
  ["text - массив", JSON.stringify({ text: ["доставка"] })],
  ["битый JSON", '{"text":'],
]) {
  test(`POST /api/triage возвращает invalid_input: ${scenario}`, async () => {
    const response = await postTriage(body);

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { status: "invalid_input" });
  });
}

for (const [text, topic] of [
  ["Когда будет доставка?", "delivery"],
  ["Какая стоимость услуги?", "pricing"],
  ["Как связаться с менеджером?", "other"],
]) {
  test(`POST /api/triage возвращает ready для темы ${topic}`, async () => {
    const response = await postTriage(JSON.stringify({ text }));

    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result, { status: "ready", topic, draft: result.draft });
    assert.equal(typeof result.draft, "string");
    assert.notEqual(result.draft.trim(), "");
  });
}

const manualReview = { status: "manual_review", topic: null, draft: null };

test("POST /api/triage возвращает manual_review по таймауту", async () => {
  const startedAt = performance.now();
  const response = await postTriage(JSON.stringify({ text: "[timeout]" }));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), manualReview);

  // К лимиту модели в 300 мс добавляем запас на HTTP и планирование таймеров.
  const elapsed = Math.round(performance.now() - startedAt);
  assert.ok(
    elapsed <= 500,
    `Ответ занял ${elapsed} мс, ожидалось не более 500 мс`,
  );
});

for (const text of ["[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
  test(`POST /api/triage возвращает manual_review для ${text}`, async () => {
    const response = await postTriage(JSON.stringify({ text }));

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), manualReview);
  });
}
