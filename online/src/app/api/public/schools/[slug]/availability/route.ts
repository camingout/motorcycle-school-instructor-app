import { NextResponse } from "next/server";
import { and, asc, eq, gte, isNull, lt, lte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  bookingRequests, courseTemplateSchoolAvailability, courseTemplates,
  instructorSchoolAssignments, instructors, lessonTypeSchoolAvailability,
  lessonTypes, lessons, organizations, scheduleIntervals, scheduleOverrides,
  scheduleOverrideIntervals, schools, weeklySchedules,
} from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const responseHeaders = { "Cache-Control": "public, max-age=15, stale-while-revalidate=30" };

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: responseHeaders });
}
function localParts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}
function zonedDateTime(date: string, time: string, timezone: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const get = (key: string) => Number(parts.find((part) => part.type === key)?.value ?? 0);
    const represented = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
    guess += target - represented;
  }
  return new Date(guess);
}
function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && aEnd > bStart;
}
function addDays(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return result.toISOString().slice(0, 10);
}
function todayInTimezone(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = (key: string) => parts.find((part) => part.type === key)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(request.url);
  const schoolId = url.searchParams.get("schoolId") ?? "";
  const itemType = url.searchParams.get("itemType");
  const itemId = url.searchParams.get("itemId") ?? "";
  const date = url.searchParams.get("date") ?? "";
  if (!UUID.test(schoolId) || !UUID.test(itemId) || !DATE.test(date) || !["lesson", "course"].includes(itemType ?? "")) return fail("Некоректні параметри запиту.");
  const parsed = localParts(date);
  if (date !== new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).toISOString().slice(0, 10)) return fail("Некоректна дата.");
  const db = getDb();
  const [org] = await db.select({ id: organizations.id, timezone: organizations.timezone })
    .from(organizations).where(and(eq(organizations.publicSlug, slug), eq(organizations.publicBookingEnabled, true), isNull(organizations.deletedAt))).limit(1);
  if (!org) return fail("Школу не знайдено.", 404);
  const today = todayInTimezone(org.timezone);
  if (date < today) return fail("Не можна обрати минулу дату.");
  if (date > addDays(today, 14)) return fail("Онлайн-запис доступний максимум на 14 днів наперед.");
  const [school] = await db.select({ id: schools.id }).from(schools).where(and(eq(schools.id, schoolId), eq(schools.organizationId, org.id), eq(schools.isActive, true))).limit(1);
  if (!school) return fail("Філію не знайдено.", 404);

  let duration = 0;
  if (itemType === "lesson") {
    const [item] = await db.select({ id: lessonTypes.id, duration: lessonTypes.defaultDurationMinutes })
      .from(lessonTypes).innerJoin(lessonTypeSchoolAvailability, and(eq(lessonTypeSchoolAvailability.organizationId, lessonTypes.organizationId), eq(lessonTypeSchoolAvailability.lessonTypeId, lessonTypes.id), eq(lessonTypeSchoolAvailability.schoolId, schoolId)))
      .where(and(eq(lessonTypes.id, itemId), eq(lessonTypes.organizationId, org.id), eq(lessonTypes.isActive, true), eq(lessonTypes.publicBookingEnabled, true))).limit(1);
    if (!item) return fail("Послуга недоступна.", 404);
    duration = item.duration;
  } else {
    const [item] = await db.select({ id: courseTemplates.id, duration: lessonTypes.defaultDurationMinutes })
      .from(courseTemplates)
      .innerJoin(courseTemplateSchoolAvailability, and(eq(courseTemplateSchoolAvailability.organizationId, courseTemplates.organizationId), eq(courseTemplateSchoolAvailability.courseTemplateId, courseTemplates.id), eq(courseTemplateSchoolAvailability.schoolId, schoolId)))
      .innerJoin(lessonTypes, and(eq(lessonTypes.organizationId, courseTemplates.organizationId), eq(lessonTypes.id, courseTemplates.lessonTypeId), eq(lessonTypes.isActive, true)))
      .innerJoin(lessonTypeSchoolAvailability, and(eq(lessonTypeSchoolAvailability.organizationId, lessonTypes.organizationId), eq(lessonTypeSchoolAvailability.lessonTypeId, lessonTypes.id), eq(lessonTypeSchoolAvailability.schoolId, schoolId)))
      .where(and(eq(courseTemplates.id, itemId), eq(courseTemplates.organizationId, org.id), eq(courseTemplates.isActive, true), eq(courseTemplates.publicBookingEnabled, true))).limit(1);
    if (!item) return fail("Курс недоступний або для нього не налаштовано тип заняття з тривалістю.", 404);
    duration = item.duration;
  }
  if (!Number.isInteger(duration) || duration <= 0) return fail("Для цієї послуги не налаштовано коректну тривалість.");

  const assigned = await db.select({ id: instructors.id, name: instructors.displayName })
    .from(instructors).innerJoin(instructorSchoolAssignments, and(eq(instructorSchoolAssignments.organizationId, instructors.organizationId), eq(instructorSchoolAssignments.instructorId, instructors.id), eq(instructorSchoolAssignments.schoolId, schoolId)))
    .where(and(eq(instructors.organizationId, org.id), eq(instructors.isActive, true), eq(instructors.publicBookingEnabled, true)));
  const instructorsList = assigned.length ? assigned : await db.select({ id: instructors.id, name: instructors.displayName })
    .from(instructors).where(and(eq(instructors.organizationId, org.id), eq(instructors.isActive, true), eq(instructors.publicBookingEnabled, true)));

  const dayStart = zonedDateTime(date, "00:00", org.timezone);
  const dayEnd = zonedDateTime(date, "23:59", org.timezone);
  const slots: { startsAt: string; time: string; instructorId: string }[] = [];

  for (const instructor of instructorsList) {
    const schedules = await db.select({ id: weeklySchedules.id, step: weeklySchedules.slotStepMinutes })
      .from(weeklySchedules).where(and(eq(weeklySchedules.organizationId, org.id), eq(weeklySchedules.instructorId, instructor.id), eq(weeklySchedules.isActive, true), lte(weeklySchedules.effectiveFrom, date))).orderBy(asc(weeklySchedules.effectiveFrom));
    const schedule = schedules[schedules.length - 1];
    if (!schedule) continue;

    const [override] = await db.select({ id: scheduleOverrides.id, working: scheduleOverrides.isWorkingDay })
      .from(scheduleOverrides).where(and(eq(scheduleOverrides.organizationId, org.id), eq(scheduleOverrides.instructorId, instructor.id), eq(scheduleOverrides.overrideDate, date))).limit(1);

    let intervals: { type: string; start: string; end: string }[] = [];
    if (override) {
      if (!override.working) continue;
      intervals = (await db.select({ type: scheduleOverrideIntervals.intervalType, start: scheduleOverrideIntervals.startsAt, end: scheduleOverrideIntervals.endsAt })
        .from(scheduleOverrideIntervals).where(and(eq(scheduleOverrideIntervals.organizationId, org.id), eq(scheduleOverrideIntervals.scheduleOverrideId, override.id))))
        .map((row) => ({ type: row.type, start: row.start, end: row.end }));
    } else {
      intervals = (await db.select({ type: scheduleIntervals.intervalType, start: scheduleIntervals.startsAt, end: scheduleIntervals.endsAt })
        .from(scheduleIntervals).where(and(eq(scheduleIntervals.organizationId, org.id), eq(scheduleIntervals.weeklyScheduleId, schedule.id), eq(scheduleIntervals.dayOfWeek, parsed.weekday))))
        .map((row) => ({ type: row.type, start: row.start, end: row.end }));
    }
    const work = intervals.filter((i) => i.type === "work");
    const breaks = intervals.filter((i) => i.type === "break");
    const occupiedLessons = await db.select({ start: lessons.startsAt, end: lessons.endsAt }).from(lessons)
      .where(and(eq(lessons.organizationId, org.id), eq(lessons.instructorId, instructor.id), isNull(lessons.deletedAt), lte(lessons.startsAt, dayEnd), gte(lessons.endsAt, dayStart)));
    const pending = await db.select({ start: bookingRequests.startsAt, duration: bookingRequests.durationMinutes }).from(bookingRequests)
      .where(and(eq(bookingRequests.organizationId, org.id), eq(bookingRequests.instructorId, instructor.id), eq(bookingRequests.status, "confirmed"), lte(bookingRequests.startsAt, dayEnd), gte(bookingRequests.startsAt, dayStart)));

    const step = schedule.step || 15;
    for (const interval of work) {
      const [sh, sm] = interval.start.split(":").map(Number);
      const [eh, em] = interval.end.split(":").map(Number);
      for (let minute = sh * 60 + sm; minute + duration <= eh * 60 + em; minute += step) {
        const hh = String(Math.floor(minute / 60)).padStart(2, "0");
        const mm = String(minute % 60).padStart(2, "0");
        const start = zonedDateTime(date, `${hh}:${mm}`, org.timezone);
        const end = new Date(start.getTime() + duration * 60_000);
        if (start <= new Date()) continue;
        if (breaks.some((b) => {
          const [bh, bm] = b.start.split(":").map(Number); const [xh, xm] = b.end.split(":").map(Number);
          return overlaps(start, end, zonedDateTime(date, `${String(bh).padStart(2,"0")}:${String(bm).padStart(2,"0")}`, org.timezone), zonedDateTime(date, `${String(xh).padStart(2,"0")}:${String(xm).padStart(2,"0")}`, org.timezone));
        })) continue;
        if (occupiedLessons.some((row) => overlaps(start, end, row.start, row.end))) continue;
        if (pending.some((row) => overlaps(start, end, row.start, new Date(row.start.getTime() + row.duration * 60_000)))) continue;
        slots.push({ startsAt: start.toISOString(), time: `${hh}:${mm}`, instructorId: instructor.id });
      }
    }
  }
  slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return NextResponse.json({ slots }, { headers: responseHeaders });
}
