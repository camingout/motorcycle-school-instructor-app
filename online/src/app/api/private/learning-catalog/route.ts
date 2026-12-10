import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { courseTemplates, lessonTypes } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
async function adminContext(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return { response: error("Unauthorized", 401) } as const;
  if (context.role !== "owner" && context.role !== "admin") {
    return { response: error("Only school administrators can manage the learning catalog", 403) } as const;
  }
  return { context } as const;
}

export async function GET(request: Request) {
  const auth = await adminContext(request);
  if ("response" in auth) return auth.response;
  const db = getDb();
  const [types, templates] = await Promise.all([
    db.select({
      id: lessonTypes.id, name: lessonTypes.name, description: lessonTypes.description,
      defaultDurationMinutes: lessonTypes.defaultDurationMinutes, priceAmount: lessonTypes.priceAmount,
      currency: lessonTypes.currency, courseLength: lessonTypes.courseLength, isActive: lessonTypes.isActive,
    }).from(lessonTypes).where(eq(lessonTypes.organizationId, auth.context.organizationId))
      .orderBy(asc(lessonTypes.name)),
    db.select({
      id: courseTemplates.id, lessonTypeId: courseTemplates.lessonTypeId, name: courseTemplates.name,
      totalLessons: courseTemplates.totalLessons, description: courseTemplates.description,
      priceAmount: courseTemplates.priceAmount, currency: courseTemplates.currency, isActive: courseTemplates.isActive,
    }).from(courseTemplates).where(eq(courseTemplates.organizationId, auth.context.organizationId))
      .orderBy(asc(courseTemplates.name)),
  ]);
  return NextResponse.json({ lessonTypes: types, courseTemplates: templates }, { headers });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await adminContext(request);
  if ("response" in auth) return auth.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }

  const kind = body.kind;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const rawPrice = body.priceAmount;
  const priceAmount = rawPrice === "" || rawPrice === null || rawPrice === undefined
    ? null
    : typeof rawPrice === "number" && Number.isFinite(rawPrice) && rawPrice >= 0
      ? String(rawPrice)
      : typeof rawPrice === "string" && /^\d+(?:\.\d{1,2})?$/.test(rawPrice) ? rawPrice : undefined;
  const currency = typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency) ? body.currency : "UAH";
  if (!name || name.length > 160 || priceAmount === undefined) return error("Перевірте назву та вартість.", 400);

  const db = getDb();
  if (kind === "lesson_type") {
    const rawDuration = body.defaultDurationMinutes;
    const duration = rawDuration === "" || rawDuration === null || rawDuration === undefined
      ? null : Number(rawDuration);
    const rawCourseLength = body.courseLength;
    const courseLength = rawCourseLength === "" || rawCourseLength === null || rawCourseLength === undefined
      ? null : Number(rawCourseLength);
    if ((duration !== null && (!Number.isInteger(duration) || duration < 1 || duration > 1440)) ||
        (courseLength !== null && (!Number.isInteger(courseLength) || courseLength < 1 || courseLength > 100))) {
      return error("Перевірте тривалість і кількість занять.", 400);
    }
    try {
      const [created] = await db.insert(lessonTypes).values({
        organizationId: auth.context.organizationId, name, description: description || null,
        defaultDurationMinutes: duration, priceAmount, currency, courseLength,
      }).returning({
        id: lessonTypes.id, name: lessonTypes.name, description: lessonTypes.description,
        defaultDurationMinutes: lessonTypes.defaultDurationMinutes, priceAmount: lessonTypes.priceAmount,
        currency: lessonTypes.currency, courseLength: lessonTypes.courseLength, isActive: lessonTypes.isActive,
      });
      return NextResponse.json({ lessonType: created }, { status: 201, headers });
    } catch {
      return error("Не вдалося створити тип заняття. Можливо, така назва вже існує.", 409);
    }
  }

  if (kind === "course_template") {
    const totalLessons = Number(body.totalLessons);
    const lessonTypeId = body.lessonTypeId === "" || body.lessonTypeId === null || body.lessonTypeId === undefined
      ? null : body.lessonTypeId;
    if (!Number.isInteger(totalLessons) || totalLessons < 1 || totalLessons > 100 ||
        (lessonTypeId !== null && (typeof lessonTypeId !== "string" || !UUID.test(lessonTypeId)))) {
      return error("Перевірте кількість занять і тип заняття.", 400);
    }
    if (lessonTypeId) {
      const [type] = await db.select({ id: lessonTypes.id }).from(lessonTypes).where(and(
        eq(lessonTypes.id, lessonTypeId), eq(lessonTypes.organizationId, auth.context.organizationId),
        eq(lessonTypes.isActive, true),
      )).limit(1);
      if (!type) return error("Тип заняття не знайдено.", 404);
    }
    try {
      const [created] = await db.insert(courseTemplates).values({
        organizationId: auth.context.organizationId, lessonTypeId, name, totalLessons,
        description: description || null, priceAmount, currency,
      }).returning({
        id: courseTemplates.id, lessonTypeId: courseTemplates.lessonTypeId, name: courseTemplates.name,
        totalLessons: courseTemplates.totalLessons, description: courseTemplates.description,
        priceAmount: courseTemplates.priceAmount, currency: courseTemplates.currency, isActive: courseTemplates.isActive,
      });
      return NextResponse.json({ courseTemplate: created }, { status: 201, headers });
    } catch {
      return error("Не вдалося створити шаблон курсу.", 400);
    }
  }
  return error("Unknown catalog item kind", 400);
}
