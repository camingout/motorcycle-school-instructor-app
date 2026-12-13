import { NextResponse } from "next/server";
import { and, eq, gte, isNull, lt, lte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  bookingRequests, courseTemplateSchoolAvailability, courseTemplates,
  instructorSchoolAssignments, instructors, lessonTypeSchoolAvailability,
  lessonTypes, lessons, organizations, schools, scheduleIntervals, scheduleOverrides,
  scheduleOverrideIntervals, weeklySchedules,
} from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PHONE = /^[+()\d\s.-]{7,32}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function localDateTime(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (key: string) => parts.find((part) => part.type === key)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
    weekday,
  };
}

function addDays(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function minutes(value: string) {
  const [hours, mins] = value.slice(0, 5).split(":").map(Number);
  return hours * 60 + mins;
}

async function isWithinInstructorSchedule(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  organizationId: string,
  instructorId: string,
  startsAt: Date,
  duration: number,
  timezone: string,
) {
  const local = localDateTime(startsAt, timezone);
  if (local.weekday < 0) return false;
  const [schedule] = await tx.select({
    id: weeklySchedules.id, step: weeklySchedules.slotStepMinutes,
  }).from(weeklySchedules).where(and(
    eq(weeklySchedules.organizationId, organizationId),
    eq(weeklySchedules.instructorId, instructorId),
    eq(weeklySchedules.isActive, true),
    lte(weeklySchedules.effectiveFrom, local.date),
  )).orderBy(sql`${weeklySchedules.effectiveFrom} desc`).limit(1);
  if (!schedule) return false;

  const [override] = await tx.select({
    id: scheduleOverrides.id, working: scheduleOverrides.isWorkingDay,
  }).from(scheduleOverrides).where(and(
    eq(scheduleOverrides.organizationId, organizationId),
    eq(scheduleOverrides.instructorId, instructorId),
    eq(scheduleOverrides.overrideDate, local.date),
  )).limit(1);

  let intervals: { type: string; start: string; end: string }[];
  if (override) {
    if (!override.working) return false;
    intervals = await tx.select({
      type: scheduleOverrideIntervals.intervalType,
      start: scheduleOverrideIntervals.startsAt,
      end: scheduleOverrideIntervals.endsAt,
    }).from(scheduleOverrideIntervals).where(and(
      eq(scheduleOverrideIntervals.organizationId, organizationId),
      eq(scheduleOverrideIntervals.scheduleOverrideId, override.id),
    ));
  } else {
    intervals = await tx.select({
      type: scheduleIntervals.intervalType,
      start: scheduleIntervals.startsAt,
      end: scheduleIntervals.endsAt,
    }).from(scheduleIntervals).where(and(
      eq(scheduleIntervals.organizationId, organizationId),
      eq(scheduleIntervals.weeklyScheduleId, schedule.id),
      eq(scheduleIntervals.dayOfWeek, local.weekday),
    ));
  }

  const startMinute = minutes(local.time);
  const endMinute = startMinute + duration;
  const workInterval = intervals.find((interval) =>
    interval.type === "work" &&
    startMinute >= minutes(interval.start) &&
    endMinute <= minutes(interval.end)
  );
  if (!workInterval) return false;
  const step = schedule.step || 15;
  if ((startMinute - minutes(workInterval.start)) % step !== 0) return false;
  return !intervals.some((interval) =>
    interval.type === "break" &&
    startMinute < minutes(interval.end) &&
    endMinute > minutes(interval.start)
  );
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return fail("Некоректний запит."); }

  const schoolId = body.schoolId;
  const itemType = body.itemType;
  const itemId = body.itemId;
  const instructorId = body.instructorId;
  const startsAtValue = body.startsAt;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" && body.email.trim() ? body.email.trim().toLowerCase() : null;
  if (typeof schoolId !== "string" || !UUID.test(schoolId) ||
      typeof itemId !== "string" || !UUID.test(itemId) ||
      typeof instructorId !== "string" || !UUID.test(instructorId) ||
      !["lesson", "course"].includes(String(itemType)) ||
      typeof startsAtValue !== "string" || !Number.isFinite(Date.parse(startsAtValue)) ||
      !name || name.length > 120 || !PHONE.test(phone) ||
      (email !== null && (email.length > 254 || !EMAIL.test(email))) ||
      body.consent !== true) return fail("Перевірте контактні дані та обов’язкову згоду на обробку персональних даних.");

  const startsAt = new Date(startsAtValue);
  if (startsAt <= new Date() || Math.abs(startsAt.getTime() - Date.parse(startsAtValue)) > 0) return fail("Оберіть майбутній час.");
  const db = getDb();
  const [org] = await db.select({
    id: organizations.id, privacyUrl: organizations.publicPrivacyPolicyUrl,
    timezone: organizations.timezone,
  }).from(organizations).where(and(
    eq(organizations.publicSlug, slug), eq(organizations.publicBookingEnabled, true),
    isNull(organizations.deletedAt),
  )).limit(1);
  if (!org || !org.privacyUrl) return fail("Публічний запис недоступний.", 404);

  const localStart = localDateTime(startsAt, org.timezone);
  const today = localDateTime(new Date(), org.timezone).date;
  if (localStart.date < today) return fail("Не можна обрати минулу дату.");
  if (localStart.date > addDays(today, 14)) return fail("Онлайн-запис доступний максимум на 14 днів наперед.");

  const [school] = await db.select({ id: schools.id }).from(schools).where(and(
    eq(schools.id, schoolId), eq(schools.organizationId, org.id), eq(schools.isActive, true),
  )).limit(1);
  if (!school) return fail("Філію не знайдено.", 404);

  const [instructor] = await db.select({ id: instructors.id }).from(instructors).where(and(
    eq(instructors.id, instructorId), eq(instructors.organizationId, org.id),
    eq(instructors.isActive, true), eq(instructors.publicBookingEnabled, true),
  )).limit(1);
  if (!instructor) return fail("Інструктор більше недоступний для запису.", 409);

  const [assignment] = await db.select({ id: instructorSchoolAssignments.id })
    .from(instructorSchoolAssignments).where(and(
      eq(instructorSchoolAssignments.organizationId, org.id),
      eq(instructorSchoolAssignments.instructorId, instructorId),
      eq(instructorSchoolAssignments.schoolId, schoolId),
    )).limit(1);
  if (!assignment) return fail("Інструктор не працює у вибраній філії.", 409);

  let itemName = "";
  let duration = 0;
  let priceAmount: string | null = null;
  let currency = "UAH";
  let lessonTypeId: string | null = null;
  let courseTemplateId: string | null = null;
  if (itemType === "lesson") {
    const [item] = await db.select({
      name: lessonTypes.name, duration: lessonTypes.defaultDurationMinutes,
      price: lessonTypes.priceAmount, currency: lessonTypes.currency,
    }).from(lessonTypes).innerJoin(lessonTypeSchoolAvailability, and(
      eq(lessonTypeSchoolAvailability.organizationId, lessonTypes.organizationId),
      eq(lessonTypeSchoolAvailability.lessonTypeId, lessonTypes.id),
      eq(lessonTypeSchoolAvailability.schoolId, schoolId),
    )).where(and(
      eq(lessonTypes.id, itemId), eq(lessonTypes.organizationId, org.id),
      eq(lessonTypes.isActive, true), eq(lessonTypes.publicBookingEnabled, true),
    )).limit(1);
    if (!item) return fail("Обрана послуга більше недоступна.", 409);
    itemName = item.name; duration = item.duration; priceAmount = item.price;
    currency = item.currency; lessonTypeId = itemId;
  } else {
    const [item] = await db.select({
      name: courseTemplates.name, totalLessons: courseTemplates.totalLessons,
      duration: lessonTypes.defaultDurationMinutes,
      price: courseTemplates.priceAmount, currency: courseTemplates.currency,
    }).from(courseTemplates).innerJoin(lessonTypes, and(
      eq(lessonTypes.organizationId, courseTemplates.organizationId),
      eq(lessonTypes.id, courseTemplates.lessonTypeId),
      eq(lessonTypes.isActive, true),
    )).innerJoin(lessonTypeSchoolAvailability, and(
      eq(lessonTypeSchoolAvailability.organizationId, lessonTypes.organizationId),
      eq(lessonTypeSchoolAvailability.lessonTypeId, lessonTypes.id),
      eq(lessonTypeSchoolAvailability.schoolId, schoolId),
    )).innerJoin(courseTemplateSchoolAvailability, and(
      eq(courseTemplateSchoolAvailability.organizationId, courseTemplates.organizationId),
      eq(courseTemplateSchoolAvailability.courseTemplateId, courseTemplates.id),
      eq(courseTemplateSchoolAvailability.schoolId, schoolId),
    )).where(and(
      eq(courseTemplates.id, itemId), eq(courseTemplates.organizationId, org.id),
      eq(courseTemplates.isActive, true), eq(courseTemplates.publicBookingEnabled, true),
    )).limit(1);
    if (!item) return fail("Обраний курс більше недоступний.", 409);
    itemName = item.name; duration = item.duration; priceAmount = item.price; currency = item.currency;
    courseTemplateId = itemId;
  }
  if (!Number.isInteger(duration) || duration <= 0) return fail("Для цієї послуги не налаштовано коректну тривалість.");
  const endsAt = new Date(startsAt.getTime() + duration * 60_000);

  try {
    const created = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${org.id + ":" + instructorId}))`);
      const withinSchedule = await isWithinInstructorSchedule(
        tx, org.id, instructorId, startsAt, duration, org.timezone,
      );
      if (!withinSchedule) throw new Error("OUTSIDE_SCHEDULE");
      const [conflict] = await tx.select({ id: lessons.id }).from(lessons).where(and(
        eq(lessons.organizationId, org.id), eq(lessons.instructorId, instructorId),
        isNull(lessons.deletedAt), lt(lessons.startsAt, endsAt), gte(lessons.endsAt, startsAt),
        sql`${lessons.status} not in ('cancelled', 'no_show')`,
      )).limit(1);
      if (conflict) throw new Error("SLOT_CONFLICT");
      const [confirmedRequest] = await tx.select({ id: bookingRequests.id }).from(bookingRequests).where(and(
        eq(bookingRequests.organizationId, org.id), eq(bookingRequests.instructorId, instructorId),
        eq(bookingRequests.status, "confirmed"), lt(bookingRequests.startsAt, endsAt),
        gte(sql<Date>`${bookingRequests.startsAt} + (${bookingRequests.durationMinutes} * interval '1 minute')`, startsAt),
      )).limit(1);
      if (confirmedRequest) throw new Error("SLOT_CONFLICT");
      const [recent] = await tx.select({ count: sql<number>`count(*)::int` }).from(bookingRequests).where(and(
        eq(bookingRequests.organizationId, org.id), eq(bookingRequests.studentPhone, phone),
        gte(bookingRequests.createdAt, new Date(Date.now() - 60 * 60 * 1000)),
      ));
      if ((recent?.count ?? 0) >= 3) throw new Error("RATE_LIMIT");
      const [row] = await tx.insert(bookingRequests).values({
        organizationId: org.id, instructorId, studentName: name, studentPhone: phone,
        studentEmail: email, schoolId, lessonTypeId, courseTemplateId,
        itemType: String(itemType), itemNameSnapshot: itemName, priceAmount,
        currency, privacyConsentAt: new Date(), startsAt, durationMinutes: duration,
        status: "pending_confirmation",
      }).returning({ id: bookingRequests.id });
      return row;
    });
    return NextResponse.json({ requestId: created.id, status: "pending_confirmation" }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "OUTSIDE_SCHEDULE") return fail("Обраний час не відповідає робочому графіку інструктора. Оновіть доступні години та оберіть інший час.", 409);
    if (cause instanceof Error && cause.message === "SLOT_CONFLICT") return fail("Цей час щойно зайняли. Оновіть доступні години та оберіть інший час.", 409);
    if (cause instanceof Error && cause.message === "RATE_LIMIT") return fail("Забагато заявок з цього номера. Спробуйте пізніше.", 429);
    throw cause;
  }
}
