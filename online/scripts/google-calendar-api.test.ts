import test from "node:test";
import assert from "node:assert/strict";
import {
  deleteGoogleCalendarLessonEvent,
  GoogleCalendarProviderError,
  refreshGoogleAccessToken,
  upsertGoogleCalendarLessonEvent,
} from "../src/lib/google-calendar/google-calendar-api.ts";

const event = {
  summary: "Учень — Практичне заняття",
  description: "Тестова подія",
  startsAt: new Date("2026-12-08T10:00:00.000Z"),
  endsAt: new Date("2026-12-08T11:00:00.000Z"),
  timeZone: "Europe/Kyiv",
};
const baseInput = {
  accessToken: "test-access-token",
  calendarId: "primary",
  idempotencyKey: "ip50000000000040008000000000000001",
  event,
};

test("creates an event with the deterministic ID and event payload", async t => {
  t.mock.method(globalThis, "fetch", async (url: URL, init?: RequestInit) => {
    assert.match(url.toString(), /\/calendars\/primary\/events$/);
    assert.equal(init?.method, "POST");
    assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer test-access-token");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.id, baseInput.idempotencyKey);
    assert.equal(body.summary, event.summary);
    assert.equal(body.start.timeZone, "Europe/Kyiv");
    return Response.json({ id: baseInput.idempotencyKey });
  });
  const id = await upsertGoogleCalendarLessonEvent(baseInput);
  assert.equal(id, baseInput.idempotencyKey);
});

test("updates an existing event instead of creating a second one", async t => {
  t.mock.method(globalThis, "fetch", async (url: URL, init?: RequestInit) => {
    assert.match(url.toString(), /\/events\/existing-event$/);
    assert.equal(init?.method, "PATCH");
    assert.equal(JSON.parse(String(init?.body)).summary, event.summary);
    return Response.json({ id: "existing-event" });
  });
  const id = await upsertGoogleCalendarLessonEvent({ ...baseInput, eventId: "existing-event" });
  assert.equal(id, "existing-event");
});

test("recovers a create whose previous response was lost by patching the deterministic ID", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: URL, init?: RequestInit) => {
    calls += 1;
    if (calls === 1) {
      assert.equal(init?.method, "POST");
      return Response.json({ error: { message: "Already exists" } }, { status: 409 });
    }
    assert.equal(init?.method, "PATCH");
    assert.match(url.toString(), new RegExp("/events/" + baseInput.idempotencyKey + "$"));
    return Response.json({ id: baseInput.idempotencyKey });
  });
  const id = await upsertGoogleCalendarLessonEvent(baseInput);
  assert.equal(calls, 2);
  assert.equal(id, baseInput.idempotencyKey);
});

test("refuses event creation without a valid deterministic ID", async () => {
  await assert.rejects(
    upsertGoogleCalendarLessonEvent({ ...baseInput, idempotencyKey: "" }),
    (error: unknown) => error instanceof GoogleCalendarProviderError && error.code === "missing_idempotency_key",
  );
});

test("treats an already-missing provider event as successfully deleted", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));
  await deleteGoogleCalendarLessonEvent({ accessToken: "token", calendarId: "primary", eventId: "gone" });
});

test("treats provider 410 and 204 delete responses as success", async t => {
  const statuses = [410, 204];
  for (const status of statuses) {
    t.mock.method(globalThis, "fetch", async () => new Response(null, { status }));
    await deleteGoogleCalendarLessonEvent({ accessToken: "token", calendarId: "primary", eventId: "gone" });
    t.mock.reset();
  }
});

test("classifies rate limits as retryable provider failures", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: { errors: [{ reason: "rateLimitExceeded" }] } }, { status: 429 }));
  await assert.rejects(
    deleteGoogleCalendarLessonEvent({ accessToken: "token", calendarId: "primary", eventId: "event" }),
    (error: unknown) => error instanceof GoogleCalendarProviderError && error.retryable && error.code === "rateLimitExceeded",
  );
});

test("recognizes revoked Google refresh tokens as invalid_grant", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: "invalid_grant" }, { status: 400 }));
  await assert.rejects(
    refreshGoogleAccessToken({ refreshToken: "revoked", clientId: "client", clientSecret: "secret" }),
    (error: unknown) => error instanceof GoogleCalendarProviderError && !error.retryable && error.code === "invalid_grant",
  );
});
