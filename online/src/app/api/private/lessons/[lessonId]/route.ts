import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { lessons, payments } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = ["scheduled", "completed", "cancelled", "no_show", "needs_confirmation"] as const;
function error(message: string, status: number) { return NextResponse.json({ error: message }, { status, headers }); }
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
async function authorizedContext(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return { response: error("Unauthorized", 401) } as const;
  if (!context.instructorId) return { response: error("Active instructor profile required", 403) } as const;
  return { context } as const;
}
type RouteContext = { params: Promise<{ lessonId: string }> };

export async function PATCH(request: Request, routeContext: RouteContext) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (!isMobileBearer && !sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await authorizedContext(request);
  if ("response" in auth) return auth.response;
  const instructorId = auth.context.instructorId;
  if (!instructorId) return error("Active instructor profile required", 403);
  const { lessonId } = await routeContext.params;
  if (!UUID.test(lessonId)) return error("Lesson not found", 404);
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  if (isMobileBearer && Object.keys(body).some((key) => !["startsAt", "endsAt", "status", "paymentReceived"].includes(key))) {
    return error("Mobile lesson updates may change only time, lesson status, and payment state", 400);
  }
  if (body.paymentReceived !== undefined && typeof body.paymentReceived !== "boolean") return error("Invalid payment state", 400);

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (body.startsAt !== undefined || body.endsAt !== undefined) {
    if (typeof body.startsAt !== "string" || typeof body.endsAt !== "string" ||
        !Number.isFinite(Date.parse(body.startsAt)) || !Number.isFinite(Date.parse(body.endsAt)) ||
        Date.parse(body.endsAt) <= Date.parse(body.startsAt)) return error("Invalid lesson time", 400);
    patch.startsAt = new Date(body.startsAt);
    patch.endsAt = new Date(body.endsAt);
  }
  if (body.durationMinutes !== undefined) {
    if (!Number.isInteger(body.durationMinutes) || Number(body.durationMinutes) < 1 || Number(body.durationMinutes) > 1440) return error("Invalid duration", 400);
    patch.durationMinutes = body.durationMinutes;
  }
  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !statuses.includes(body.status as typeof statuses[number])) return error("Invalid status", 400);
    patch.status = body.status;
  }
  if (body.notes !== undefined) {
    if (body.notes !== null && typeof body.notes !== "string") return error("Invalid notes", 400);
    patch.notes = typeof body.notes === "string" ? body.notes.slice(0, 4000) : null;
  }
  if (Object.keys(patch).length === 1 && body.paymentReceived === undefined) return error("No supported changes provided", 400);

  const db = getDb();
  const updated = await db.transaction(async (tx) => {
    const where = and(
      eq(lessons.id, lessonId), eq(lessons.organizationId, auth.context.organizationId),
      eq(lessons.instructorId, instructorId), isNull(lessons.deletedAt),
    );
    const [existing] = await tx.select({ studentId: lessons.studentId, priceAmount: lessons.priceAmount, currency: lessons.currency }).from(lessons).where(where).limit(1);
    if (!existing) return null;
    const [lesson] = await tx.update(lessons).set(patch).where(where).returning({ id: lessons.id, startsAt: lessons.startsAt, endsAt: lessons.endsAt, status: lessons.status, durationMinutes: lessons.durationMinutes, notes: lessons.notes });
    if (!lesson) return null;
    if (body.paymentReceived === true) {
      const [paidPayment] = await tx.select({ id: payments.id }).from(payments).where(and(
        eq(payments.organizationId, auth.context.organizationId), eq(payments.lessonId, lessonId), eq(payments.status, "paid"),
      )).limit(1);
      if (!paidPayment) await tx.insert(payments).values({
        organizationId: auth.context.organizationId, studentId: existing.studentId, lessonId,
        amount: existing.priceAmount && Number(existing.priceAmount) > 0 ? existing.priceAmount : null, currency: existing.currency, status: "paid", paidAt: new Date(),
      });
    } else if (body.paymentReceived === false) {
      await tx.update(payments).set({ status: "cancelled", paidAt: null }).where(and(
        eq(payments.organizationId, auth.context.organizationId), eq(payments.lessonId, lessonId), eq(payments.status, "paid"),
      ));
    }
    return lesson;
  });
  if (!updated) return error("Lesson not found", 404);
  return NextResponse.json({ lesson: updated }, { headers });
}

export async function DELETE(request: Request, routeContext: RouteContext) {
  const isMobileBearer = request.headers.get("authorization")?.startsWith("Bearer ") ?? false;
  if (!isMobileBearer && !sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await authorizedContext(request);
  if ("response" in auth) return auth.response;
  const instructorId = auth.context.instructorId;
  if (!instructorId) return error("Active instructor profile required", 403);
  const { lessonId } = await routeContext.params;
  if (!UUID.test(lessonId)) return error("Lesson not found", 404);
  const now = new Date();
  const db = getDb();
  const deleted = await db.transaction(async (tx) => {
    const [lesson] = await tx.update(lessons).set({
      deletedAt: now, status: "cancelled", updatedAt: now,
    }).where(and(
      eq(lessons.id, lessonId), eq(lessons.organizationId, auth.context.organizationId),
      eq(lessons.instructorId, instructorId), isNull(lessons.deletedAt),
    )).returning({ id: lessons.id });
    if (!lesson) return null;
    return lesson;
  });
  if (!deleted) return error("Lesson not found", 404);
  return NextResponse.json({ deleted: true, lessonId: deleted.id }, { headers });
}
