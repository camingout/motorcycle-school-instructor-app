import test from "node:test";
import assert from "node:assert/strict";
import {
  deleteGoogleCalendarLessonEvent,
  GoogleCalendarProviderError,
  listGoogleWritableCalendars,
  refreshGoogleAccessToken,
  upsertGoogleCalendarLessonEvent,
} from "../src/lib/google-calendar/google-calendar-api.ts";

const ownership = {
  organizationId: "org-1",
  lessonId: "lesson-1",
  connectionId: "connection-1",
};
const privateMarker = {
  instructorPro: "1",
  organizationId: ownership.organizationId,
  lessonId: ownership.lessonId,
  connectionId: ownership.connectionId,
};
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
  ownership,
  event,
};
const ownedResource = {
  id: baseInput.idempotencyKey,
  etag: '"etag-1"',
  extendedProperties: { private: privateMarker },
};

test("creates an event with deterministic ID and private ownership marker", async t => {
  t.mock.method(globalThis, "fetch", async (url: URL, init?: RequestInit) => {
    assert.match(url.toString(), /\/calendars\/primary\/events$/);
    assert.equal(init?.method, "POST");
    assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer test-access-token");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.id, baseInput.idempotencyKey);
    assert.equal(body.summary, event.summary);
    assert.equal(body.start.timeZone, "Europe/Kyiv");
    assert.deepEqual(body.extendedProperties.private, privateMarker);
    return Response.json({ id: baseInput.idempotencyKey });
  });
  const id = await upsertGoogleCalendarLessonEvent(baseInput);
  assert.equal(id, baseInput.idempotencyKey);
});

test("updates an existing event only after verifying its ownership marker", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: URL, init?: RequestInit) => {
    calls += 1;
    if (calls === 1) {
      assert.equal(init?.method, undefined);
      return Response.json(ownedResource);
    }
    assert.match(url.toString(), /\/events\/ip50000000000040008000000000000001$/);
    assert.equal(init?.method, "PATCH");
    assert.equal((init?.headers as Record<string, string>)["If-Match"], '"etag-1"');
    assert.deepEqual(JSON.parse(String(init?.body)).extendedProperties.private, privateMarker);
    return Response.json({ id: baseInput.idempotencyKey });
  });
  const id = await upsertGoogleCalendarLessonEvent({ ...baseInput, eventId: baseInput.idempotencyKey });
  assert.equal(calls, 2);
  assert.equal(id, baseInput.idempotencyKey);
});

test("refuses to update an event owned by another lesson or connection", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    ...ownedResource,
    extendedProperties: { private: { ...privateMarker, lessonId: "another-lesson" } },
  }));
  await assert.rejects(
    upsertGoogleCalendarLessonEvent({ ...baseInput, eventId: "foreign-event" }),
    (error: unknown) => error instanceof GoogleCalendarProviderError && error.code === "event_marker_mismatch" && !error.retryable,
  );
});

test("recovers a create conflict only after verifying the existing event marker", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url: URL, init?: RequestInit) => {
    calls += 1;
    if (calls === 1) {
      assert.equal(init?.method, "POST");
      return Response.json({ error: { message: "Already exists" } }, { status: 409 });
    }
    if (calls === 2) return Response.json(ownedResource);
    assert.equal(init?.method, "PATCH");
    return Response.json({ id: baseInput.idempotencyKey });
  });
  const id = await upsertGoogleCalendarLessonEvent(baseInput);
  assert.equal(calls, 3);
  assert.equal(id, baseInput.idempotencyKey);
});

test("treats an already-missing provider event as successfully deleted", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));
  await deleteGoogleCalendarLessonEvent({
    accessToken: "token", calendarId: "primary", eventId: "gone", ownership,
  });
});

test("deletes an event only after verifying its private ownership marker", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url: URL, init?: RequestInit) => {
    calls += 1;
    if (calls === 1) return Response.json(ownedResource);
    assert.equal(init?.method, "DELETE");
    assert.equal((init?.headers as Record<string, string>)["If-Match"], '"etag-1"');
    return new Response(null, { status: 204 });
  });
  await deleteGoogleCalendarLessonEvent({
    accessToken: "token", calendarId: "primary",
    eventId: baseInput.idempotencyKey, ownership,
  });
  assert.equal(calls, 2);
});

test("refuses to delete an event whose ownership marker does not match", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    ...ownedResource,
    extendedProperties: { private: { ...privateMarker, connectionId: "other-connection" } },
  }));
  await assert.rejects(
    deleteGoogleCalendarLessonEvent({
      accessToken: "token", calendarId: "primary", eventId: "foreign-event", ownership,
    }),
    (error: unknown) => error instanceof GoogleCalendarProviderError && error.code === "event_marker_mismatch",
  );
});

test("classifies rate limits as retryable provider failures", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    if (calls === 1) return Response.json(ownedResource);
    return Response.json({ error: { errors: [{ reason: "rateLimitExceeded" }] } }, { status: 429 });
  });
  await assert.rejects(
    deleteGoogleCalendarLessonEvent({
      accessToken: "token", calendarId: "primary", eventId: baseInput.idempotencyKey, ownership,
    }),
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

test("refreshes an access token using the stored refresh token", async t => {
  t.mock.method(globalThis, "fetch", async (url: URL, init?: RequestInit) => {
    assert.equal(url.toString(), "https://oauth2.googleapis.com/token");
    assert.equal(init?.method, "POST");
    const body = new URLSearchParams(String(init?.body));
    assert.equal(body.get("grant_type"), "refresh_token");
    assert.equal(body.get("refresh_token"), "stored-refresh-token");
    return Response.json({ access_token: "short-lived-access-token", expires_in: 3600 });
  });
  const token = await refreshGoogleAccessToken({
    refreshToken: "stored-refresh-token", clientId: "client-id", clientSecret: "client-secret",
  });
  assert.equal(token, "short-lived-access-token");
});

test("lists only writable calendars and follows pagination", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    calls += 1;
    if (calls === 1) {
      assert.equal(new URL(url).searchParams.get("maxResults"), "250");
      return Response.json({
        items: [
          { id: "primary", summary: "My calendar", primary: true, accessRole: "owner" },
          { id: "read-only", summary: "Read only", accessRole: "reader" },
        ],
        nextPageToken: "page-2",
      });
    }
    assert.equal(new URL(url).searchParams.get("pageToken"), "page-2");
    return Response.json({ items: [{ id: "team", summary: "Team", accessRole: "writer" }] });
  });
  const calendars = await listGoogleWritableCalendars("access-token");
  assert.equal(calls, 2);
  assert.deepEqual(calendars.map(calendar => calendar.id), ["primary", "team"]);
});
