import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { server } from "./server.mjs";

let url;
before(async () => {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}/api/triage`;
});
after(() => new Promise(resolve => server.close(resolve)));

async function post(body) {
  const response = await fetch(url, { method: "POST", body,
    headers: { "Content-Type": "application/json" } });
  return [response.status, await response.json()];
}

for (const body of ["{", "null", "{}", '{"text":42}', '{"text":""}', '{"text":"  "}', "[]"]) {
  test(`invalid input: ${body}`, async () => {
    assert.deepEqual(await post(body), [400, { status: "invalid_input" }]);
  });
}

for (const [text, topic] of [[" Доставка ", "delivery"], ["Цена?", "pricing"], ["Вопрос", "other"]]) {
  test(`ready: ${topic}`, async () => {
    const [status, result] = await post(JSON.stringify({ text }));
    assert.equal(status, 200);
    assert.equal(result.status, "ready");
    assert.equal(result.topic, topic);
    assert.ok(result.draft.trim());
  });
}

for (const text of ["[timeout]", "[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
  test(`manual review: ${text}`, async () => {
    const started = performance.now();
    assert.deepEqual(await post(JSON.stringify({ text })), [
      200, { status: "manual_review", topic: null, draft: null },
    ]);
    // Allow local HTTP overhead, while rejecting a wait for the full 1200 ms mock delay.
    if (text === "[timeout]") assert.ok(performance.now() - started < 1000);
  });
}
