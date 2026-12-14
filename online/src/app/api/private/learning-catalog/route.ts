import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getMobileOrganizationContexts } from "@/lib/mobile-organization-context";
import { getDb } from "@/lib/db";
import { verifyMobileAccessToken } from "@/lib/mobile-auth";
import { courseTemplateSchoolAvailability, courseTemplates, instructorSchoolAssignments, lessonTypeSchoolAvailability, lessonTypes, schools } from "@/lib/db/schema";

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
function parsePrice(value: unknown): string | null | undefined {
  if (value === "" || value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return String(value);
  if (typeof value === "string" && /^\d+(?:\.\d{1,2})?$/.test(value)) return value;
  return undefined;
}
function parseOptionalInteger(value: unknown, min: number, max: number): number | null | undefined {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
}

export async function GET(request: Request) {
  const db = getDb();
  const authorization = request.headers.get("authorization");
  const isMobile = Boolean(authorization?.startsWith("Bearer "));
  const mobileContexts = isMobile ? await getMobileOrganizationContexts(authorization) : [];
  if (isMobile && !verifyMobileAccessToken(authorization!.slice("Bearer ".length).trim())) return error("Unauthorized", 401);
  // Android receives catalogs only from connected motorcycle-school organizations.
  // Personal lesson types and courses remain in local Android storage.
  const contexts = mobileContexts;

  const webContext = isMobile ? null : await getRequestOrganizationContext(request);
  if (!isMobile && !webContext) return error("Unauthorized", 401);

  const organizations = isMobile ? contexts : webContext ? [webContext] : [];
  const catalogs = await Promise.all(organizations.map(async (context) => {
    const [types, templates, activeSchools] = await Promise.all([
      db.select({
        id: lessonTypes.id, organizationId: lessonTypes.organizationId,
        name: lessonTypes.name, description: lessonTypes.description,
        defaultDurationMinutes: lessonTypes.defaultDurationMinutes, priceAmount: lessonTypes.priceAmount,
        currency: lessonTypes.currency, courseLength: lessonTypes.courseLength, isActive: lessonTypes.isActive,
      }).from(lessonTypes).where(eq(lessonTypes.organizationId, context.organizationId))
        .orderBy(asc(lessonTypes.name)),
      db.select({
        id: courseTemplates.id, organizationId: courseTemplates.organizationId,
        lessonTypeId: courseTemplates.lessonTypeId, name: courseTemplates.name,
        totalLessons: courseTemplates.totalLessons, durationMinutes: courseTemplates.durationMinutes, description: courseTemplates.description,
        priceAmount: courseTemplates.priceAmount, currency: courseTemplates.currency, isActive: courseTemplates.isActive,
      }).from(courseTemplates).where(eq(courseTemplates.organizationId, context.organizationId))
        .orderBy(asc(courseTemplates.name)),
      db.select({ id: schools.id, name: schools.name, color: schools.color })
        .from(schools).where(and(eq(schools.organizationId, context.organizationId), eq(schools.isActive, true)))
        .orderBy(asc(schools.createdAt), asc(schools.name)),
    ]);

    const [typeAvailability, templateAvailability] = await Promise.all([
      isMobile
        ? db.select({ itemId: lessonTypeSchoolAvailability.lessonTypeId, schoolId: lessonTypeSchoolAvailability.schoolId })
            .from(lessonTypeSchoolAvailability)
            .innerJoin(schools, and(
              eq(schools.organizationId, lessonTypeSchoolAvailability.organizationId),
              eq(schools.id, lessonTypeSchoolAvailability.schoolId),
              eq(schools.isActive, true),
            ))
            .innerJoin(instructorSchoolAssignments, and(
              eq(instructorSchoolAssignments.organizationId, lessonTypeSchoolAvailability.organizationId),
              eq(instructorSchoolAssignments.schoolId, lessonTypeSchoolAvailability.schoolId),
              eq(instructorSchoolAssignments.instructorId, context.instructorId ?? ""),
            ))
            .where(eq(lessonTypeSchoolAvailability.organizationId, context.organizationId))
        : db.select({ itemId: lessonTypeSchoolAvailability.lessonTypeId, schoolId: lessonTypeSchoolAvailability.schoolId })
            .from(lessonTypeSchoolAvailability)
            .innerJoin(schools, and(
              eq(schools.organizationId, lessonTypeSchoolAvailability.organizationId),
              eq(schools.id, lessonTypeSchoolAvailability.schoolId),
              eq(schools.isActive, true),
            ))
            .where(eq(lessonTypeSchoolAvailability.organizationId, context.organizationId)),
      isMobile
        ? db.select({ itemId: courseTemplateSchoolAvailability.courseTemplateId, schoolId: courseTemplateSchoolAvailability.schoolId })
            .from(courseTemplateSchoolAvailability)
            .innerJoin(schools, and(
              eq(schools.organizationId, courseTemplateSchoolAvailability.organizationId),
              eq(schools.id, courseTemplateSchoolAvailability.schoolId),
              eq(schools.isActive, true),
            ))
            .innerJoin(instructorSchoolAssignments, and(
              eq(instructorSchoolAssignments.organizationId, courseTemplateSchoolAvailability.organizationId),
              eq(instructorSchoolAssignments.schoolId, courseTemplateSchoolAvailability.schoolId),
              eq(instructorSchoolAssignments.instructorId, context.instructorId ?? ""),
            ))
            .where(eq(courseTemplateSchoolAvailability.organizationId, context.organizationId))
        : db.select({ itemId: courseTemplateSchoolAvailability.courseTemplateId, schoolId: courseTemplateSchoolAvailability.schoolId })
            .from(courseTemplateSchoolAvailability)
            .innerJoin(schools, and(
              eq(schools.organizationId, courseTemplateSchoolAvailability.organizationId),
              eq(schools.id, courseTemplateSchoolAvailability.schoolId),
              eq(schools.isActive, true),
            ))
            .where(eq(courseTemplateSchoolAvailability.organizationId, context.organizationId)),
    ]);

    const typeSchoolIds = new Map<string, string[]>();
    for (const row of typeAvailability) typeSchoolIds.set(row.itemId, [...(typeSchoolIds.get(row.itemId) ?? []), row.schoolId]);
    const templateSchoolIds = new Map<string, string[]>();
    for (const row of templateAvailability) templateSchoolIds.set(row.itemId, [...(templateSchoolIds.get(row.itemId) ?? []), row.schoolId]);

    const visibleSchools = isMobile ? [] : activeSchools;

    return {
      organizationId: context.organizationId,
      organizationName: context.organizationName,
      schools: visibleSchools,
      lessonTypes: types.map(type => ({ ...type, schoolIds: typeSchoolIds.get(type.id) ?? [] })),
      courseTemplates: templates.map(template => ({ ...template, schoolIds: templateSchoolIds.get(template.id) ?? [] })),
    };
  }));

  if (isMobile) {
    // School membership is separately returned by instructor-directory; only availability
    // for explicitly assigned schools is included in this mobile catalog response.
    return NextResponse.json({
      organizations: catalogs,
      lessonTypes: catalogs.flatMap(item => item.lessonTypes.map(type => ({ ...type, organizationName: item.organizationName }))),
      courseTemplates: catalogs.flatMap(item => item.courseTemplates.map(template => ({ ...template, organizationName: item.organizationName }))),
    }, { headers });
  }
  return NextResponse.json({
    lessonTypes: catalogs[0]?.lessonTypes ?? [],
    courseTemplates: catalogs[0]?.courseTemplates ?? [],
    schools: catalogs[0]?.schools ?? [],
  }, { headers });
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
  const priceAmount = parsePrice(body.priceAmount);
  const currency = typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency) ? body.currency : "UAH";
  if (!name || name.length > 160 || priceAmount === undefined) return error("Перевірте назву та вартість.", 400);

  const db = getDb();
  if (kind === "lesson_type") {
    const parsedDuration = parseOptionalInteger(body.defaultDurationMinutes, 1, 1440);
    const duration = parsedDuration ?? 60;
    const courseLength = parseOptionalInteger(body.courseLength, 1, 100);
    if (parsedDuration === undefined || courseLength === undefined) return error("Тривалість має бути додатним числом, перевірте також кількість занять.", 400);
    try {
      const created = await db.transaction(async tx => {
        const [item] = await tx.insert(lessonTypes).values({
          organizationId: auth.context.organizationId, name, description: description || null,
          defaultDurationMinutes: duration, priceAmount, currency, courseLength,
        }).returning({
          id: lessonTypes.id, organizationId: lessonTypes.organizationId, name: lessonTypes.name,
          description: lessonTypes.description, defaultDurationMinutes: lessonTypes.defaultDurationMinutes,
          priceAmount: lessonTypes.priceAmount, currency: lessonTypes.currency,
          courseLength: lessonTypes.courseLength, isActive: lessonTypes.isActive,
        });
        const activeSchools = await tx.select({ schoolId: schools.id }).from(schools).where(and(
          eq(schools.organizationId, auth.context.organizationId), eq(schools.isActive, true),
        ));
        if (activeSchools.length) await tx.insert(lessonTypeSchoolAvailability).values(activeSchools.map(school => ({
          organizationId: auth.context.organizationId, lessonTypeId: item.id, schoolId: school.schoolId,
        })));
        return item;
      });
      return NextResponse.json({ lessonType: created }, { status: 201, headers });
    } catch {
      return error("Не вдалося створити тип заняття. Можливо, така назва вже існує.", 409);
    }
  }

  if (kind === "course_template") {
    const totalLessons = parseOptionalInteger(body.totalLessons, 1, 100);
    const durationMinutes = parseOptionalInteger(body.durationMinutes, 1, 1440);
    const lessonTypeId = typeof body.lessonTypeId === "string" && body.lessonTypeId ? body.lessonTypeId : null;
    if (totalLessons === null || totalLessons === undefined || durationMinutes === null || durationMinutes === undefined ||
        (lessonTypeId !== null && !UUID.test(lessonTypeId))) {
      return error("Перевірте тривалість одного заняття та кількість занять.", 400);
    }
    if (lessonTypeId) {
      const [type] = await db.select({ id: lessonTypes.id }).from(lessonTypes).where(and(
        eq(lessonTypes.id, lessonTypeId), eq(lessonTypes.organizationId, auth.context.organizationId),
        eq(lessonTypes.isActive, true),
      )).limit(1);
      if (!type) return error("Тип заняття не знайдено.", 404);
    }
    try {
      const created = await db.transaction(async tx => {
        const [item] = await tx.insert(courseTemplates).values({
          organizationId: auth.context.organizationId, lessonTypeId, name, totalLessons, durationMinutes,
          description: description || null, priceAmount, currency,
        }).returning({
          id: courseTemplates.id, organizationId: courseTemplates.organizationId,
          lessonTypeId: courseTemplates.lessonTypeId, name: courseTemplates.name,
          totalLessons: courseTemplates.totalLessons, durationMinutes: courseTemplates.durationMinutes, description: courseTemplates.description,
          priceAmount: courseTemplates.priceAmount, currency: courseTemplates.currency, isActive: courseTemplates.isActive,
        });
        const activeSchools = await tx.select({ schoolId: schools.id }).from(schools).where(and(
          eq(schools.organizationId, auth.context.organizationId), eq(schools.isActive, true),
        ));
        if (activeSchools.length) await tx.insert(courseTemplateSchoolAvailability).values(activeSchools.map(school => ({
          organizationId: auth.context.organizationId, courseTemplateId: item.id, schoolId: school.schoolId,
        })));
        return item;
      });
      return NextResponse.json({ courseTemplate: created }, { status: 201, headers });
    } catch {
      return error("Не вдалося створити шаблон курсу.", 409);
    }
  }
  if (kind === "convert") {
    const id = typeof body.id === "string" ? body.id : "";
    const targetKind = body.targetKind;
    if (!UUID.test(id) || (targetKind !== "lesson_type" && targetKind !== "course_template")) {
      return error("Некоректні параметри перетворення.", 400);
    }
    const totalLessons = targetKind === "course_template" ? parseOptionalInteger(body.totalLessons, 1, 100) : null;
    const duration = targetKind === "lesson_type" ? parseOptionalInteger(body.defaultDurationMinutes, 1, 1440) : null;
    if ((targetKind === "course_template" && (totalLessons === null || totalLessons === undefined)) ||
        (targetKind === "lesson_type" && (duration === null || duration === undefined))) {
      return error(targetKind === "course_template" ? "Вкажіть кількість навчальних одиниць." : "Вкажіть тривалість заняття.", 400);
    }
    try {
      const converted = await db.transaction(async (tx) => {
        if (targetKind === "course_template") {
          const [source] = await tx.select().from(lessonTypes).where(and(
            eq(lessonTypes.id, id), eq(lessonTypes.organizationId, auth.context.organizationId),
          )).limit(1);
          if (!source) throw new Error("SOURCE_NOT_FOUND");
          const [created] = await tx.insert(courseTemplates).values({
            organizationId: auth.context.organizationId, lessonTypeId: source.id, name: source.name,
            totalLessons: totalLessons!, durationMinutes: source.defaultDurationMinutes, description: source.description, priceAmount: source.priceAmount,
            currency: source.currency, isActive: source.isActive,
          }).returning({ id: courseTemplates.id, name: courseTemplates.name });
          const sourceSchools = await tx.select({ schoolId: lessonTypeSchoolAvailability.schoolId })
            .from(lessonTypeSchoolAvailability).where(and(
              eq(lessonTypeSchoolAvailability.organizationId, auth.context.organizationId),
              eq(lessonTypeSchoolAvailability.lessonTypeId, source.id),
            ));
          if (sourceSchools.length) await tx.insert(courseTemplateSchoolAvailability).values(sourceSchools.map(row => ({
            organizationId: auth.context.organizationId, courseTemplateId: created.id, schoolId: row.schoolId,
          }))).onConflictDoNothing();
          await tx.update(lessonTypes).set({ isActive: false, updatedAt: new Date() }).where(and(
            eq(lessonTypes.id, source.id), eq(lessonTypes.organizationId, auth.context.organizationId),
          ));
          return { kind: "course_template", ...created };
        }
        const [source] = await tx.select().from(courseTemplates).where(and(
          eq(courseTemplates.id, id), eq(courseTemplates.organizationId, auth.context.organizationId),
        )).limit(1);
        if (!source) throw new Error("SOURCE_NOT_FOUND");
        const [existingType] = await tx.select({ id: lessonTypes.id }).from(lessonTypes).where(and(
          eq(lessonTypes.organizationId, auth.context.organizationId), eq(lessonTypes.name, source.name),
        )).limit(1);
        const [created] = existingType
          ? await tx.update(lessonTypes).set({
              description: source.description, defaultDurationMinutes: duration!, priceAmount: source.priceAmount,
              currency: source.currency, isActive: source.isActive, updatedAt: new Date(),
            }).where(and(eq(lessonTypes.id, existingType.id), eq(lessonTypes.organizationId, auth.context.organizationId)))
              .returning({ id: lessonTypes.id, name: lessonTypes.name })
          : await tx.insert(lessonTypes).values({
              organizationId: auth.context.organizationId, name: source.name, description: source.description,
              defaultDurationMinutes: duration!, priceAmount: source.priceAmount, currency: source.currency,
              isActive: source.isActive,
            }).returning({ id: lessonTypes.id, name: lessonTypes.name });
        const sourceSchools = await tx.select({ schoolId: courseTemplateSchoolAvailability.schoolId })
          .from(courseTemplateSchoolAvailability).where(and(
            eq(courseTemplateSchoolAvailability.organizationId, auth.context.organizationId),
            eq(courseTemplateSchoolAvailability.courseTemplateId, source.id),
          ));
        if (sourceSchools.length) await tx.insert(lessonTypeSchoolAvailability).values(sourceSchools.map(row => ({
          organizationId: auth.context.organizationId, lessonTypeId: created.id, schoolId: row.schoolId,
        }))).onConflictDoNothing();
        await tx.update(courseTemplates).set({ isActive: false, updatedAt: new Date() }).where(and(
          eq(courseTemplates.id, source.id), eq(courseTemplates.organizationId, auth.context.organizationId),
        ));
        return { kind: "lesson_type", ...created };
      });
      return NextResponse.json({ converted }, { headers });
    } catch (cause) {
      if (cause instanceof Error && cause.message === "SOURCE_NOT_FOUND") return error("Запис не знайдено.", 404);
      return error("Не вдалося змінити тип запису. Перевірте, чи немає активного запису з такою назвою.", 409);
    }
  }

  return error("Unknown catalog item kind", 400);
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await adminContext(request);
  if ("response" in auth) return auth.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const id = typeof body.id === "string" ? body.id : "";
  const kind = body.kind;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const priceAmount = parsePrice(body.priceAmount);
  const currency = typeof body.currency === "string" && /^[A-Z]{3}$/.test(body.currency) ? body.currency : "UAH";
  if (!UUID.test(id) || !name || name.length > 160 || priceAmount === undefined) return error("Перевірте дані запису.", 400);

  const db = getDb();
  const requestedSchoolIds = body.schoolIds === undefined ? undefined : body.schoolIds;
  if (requestedSchoolIds !== undefined &&
      (!Array.isArray(requestedSchoolIds) || requestedSchoolIds.some(value => typeof value !== "string" || !UUID.test(value)) ||
       new Set(requestedSchoolIds).size !== requestedSchoolIds.length)) {
    return error("Перевірте список шкіл для цього запису.", 400);
  }
  if (Array.isArray(requestedSchoolIds)) {
    const validSchools = await db.select({ id: schools.id }).from(schools).where(and(
      eq(schools.organizationId, auth.context.organizationId), eq(schools.isActive, true),
    ));
    const validIds = new Set(validSchools.map(school => school.id));
    if (requestedSchoolIds.some(value => !validIds.has(value as string))) {
      return error("Одна або кілька шкіл не належать організації або неактивні.", 400);
    }
  }
  try {
    if (kind === "lesson_type") {
      const parsedDuration = parseOptionalInteger(body.defaultDurationMinutes, 1, 1440);
      const duration = parsedDuration ?? 60;
      const courseLength = parseOptionalInteger(body.courseLength, 1, 100);
      if (parsedDuration === undefined || courseLength === undefined) return error("Тривалість має бути додатним числом, перевірте також кількість занять.", 400);
      const updated = await db.transaction(async tx => {
        const [item] = await tx.update(lessonTypes).set({
          name, description: description || null, defaultDurationMinutes: duration,
          priceAmount, currency, courseLength, updatedAt: new Date(),
        }).where(and(eq(lessonTypes.id, id), eq(lessonTypes.organizationId, auth.context.organizationId)))
          .returning({ id: lessonTypes.id });
        if (!item) return false;
        if (Array.isArray(requestedSchoolIds)) {
          await tx.delete(lessonTypeSchoolAvailability).where(and(
            eq(lessonTypeSchoolAvailability.organizationId, auth.context.organizationId),
            eq(lessonTypeSchoolAvailability.lessonTypeId, id),
          ));
          if (requestedSchoolIds.length) await tx.insert(lessonTypeSchoolAvailability).values(
            requestedSchoolIds.map(schoolId => ({
              organizationId: auth.context.organizationId, lessonTypeId: id, schoolId: schoolId as string,
            })),
          );
        }
        return true;
      });
      return updated ? NextResponse.json({ updated: true }, { headers }) : error("Тип заняття не знайдено.", 404);
    }
    if (kind === "course_template") {
      const totalLessons = parseOptionalInteger(body.totalLessons, 1, 100);
      const durationMinutes = parseOptionalInteger(body.durationMinutes, 1, 1440);
      const lessonTypeId = typeof body.lessonTypeId === "string" && body.lessonTypeId ? body.lessonTypeId : null;
      if (totalLessons === null || totalLessons === undefined || durationMinutes === null || durationMinutes === undefined ||
          (lessonTypeId !== null && !UUID.test(lessonTypeId))) return error("Перевірте тривалість одного заняття та параметри курсу.", 400);
      if (lessonTypeId) {
        const [type] = await db.select({ id: lessonTypes.id }).from(lessonTypes).where(and(
          eq(lessonTypes.id, lessonTypeId), eq(lessonTypes.organizationId, auth.context.organizationId),
          eq(lessonTypes.isActive, true),
        )).limit(1);
        if (!type) return error("Тип заняття не знайдено.", 404);
      }
      const updated = await db.transaction(async tx => {
        const [item] = await tx.update(courseTemplates).set({
          name, totalLessons, durationMinutes, lessonTypeId, description: description || null,
          priceAmount, currency, updatedAt: new Date(),
        }).where(and(eq(courseTemplates.id, id), eq(courseTemplates.organizationId, auth.context.organizationId)))
          .returning({ id: courseTemplates.id });
        if (!item) return false;
        if (Array.isArray(requestedSchoolIds)) {
          await tx.delete(courseTemplateSchoolAvailability).where(and(
            eq(courseTemplateSchoolAvailability.organizationId, auth.context.organizationId),
            eq(courseTemplateSchoolAvailability.courseTemplateId, id),
          ));
          if (requestedSchoolIds.length) await tx.insert(courseTemplateSchoolAvailability).values(
            requestedSchoolIds.map(schoolId => ({
              organizationId: auth.context.organizationId, courseTemplateId: id, schoolId: schoolId as string,
            })),
          );
        }
        return true;
      });
      return updated ? NextResponse.json({ updated: true }, { headers }) : error("Шаблон курсу не знайдено.", 404);
    }
    return error("Unknown catalog item kind", 400);
  } catch {
    return error("Не вдалося оновити запис. Перевірте унікальність назви.", 409);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const auth = await adminContext(request);
  if ("response" in auth) return auth.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  const id = typeof body.id === "string" ? body.id : "";
  const kind = body.kind;
  if (!UUID.test(id) || typeof body.isActive !== "boolean") return error("Invalid catalog status", 400);
  const db = getDb();
  if (kind === "lesson_type") {
    const [updated] = await db.update(lessonTypes).set({ isActive: body.isActive, updatedAt: new Date() })
      .where(and(eq(lessonTypes.id, id), eq(lessonTypes.organizationId, auth.context.organizationId)))
      .returning({ id: lessonTypes.id });
    return updated ? NextResponse.json({ updated: true }, { headers }) : error("Тип заняття не знайдено.", 404);
  }
  if (kind === "course_template") {
    const [updated] = await db.update(courseTemplates).set({ isActive: body.isActive, updatedAt: new Date() })
      .where(and(eq(courseTemplates.id, id), eq(courseTemplates.organizationId, auth.context.organizationId)))
      .returning({ id: courseTemplates.id });
    return updated ? NextResponse.json({ updated: true }, { headers }) : error("Шаблон курсу не знайдено.", 404);
  }
  return error("Unknown catalog item kind", 400);
}
