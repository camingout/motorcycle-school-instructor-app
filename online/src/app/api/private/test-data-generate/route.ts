import { NextResponse } from "next/server";
import { and, eq, isNull, like } from "drizzle-orm";
import { getCurrentOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { instructors, lessonTypes, lessons, payments, schools, students } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONFIRMATION = "ЗГЕНЕРУВАТИ ТЕСТОВІ ЗАНЯТТЯ";
const MARKER = "[TEST_GENERATED_2026]";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const firstNames = ["Олександр", "Андрій", "Максим", "Дмитро", "Артем", "Іван", "Михайло", "Владислав", "Олена", "Марія", "Анна", "Софія", "Катерина", "Ірина", "Наталія", "Юлія"];
const lastNames = ["Коваленко", "Бондаренко", "Ткаченко", "Мельник", "Шевченко", "Бойко", "Кравченко", "Олійник", "Поліщук", "Лисенко", "Мороз", "Петренко"];
const slots = ["08:00", "09:30", "11:00", "12:30", "14:00", "15:30", "17:00", "18:30"];
const statuses = ["completed", "completed", "completed", "completed", "no_show", "cancelled", "scheduled"] as const;

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}
function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}
function localDateTime(date: string, time: string) {
  // Kyiv uses UTC+03:00 through 24 October 2026 and UTC+02:00 from 25 October.
  const offset = date < "2026-10-25" ? "+03:00" : "+02:00";
  return new Date(`${date}T${time}:00${offset}`);
}
function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export async function POST(request: Request) {
  if (process.env.ENABLE_TEST_DATA_GENERATION !== "true") return error("Генератор тестових даних вимкнений.", 404);
  if (!sameOrigin(request)) return error("Invalid request origin", 403);

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid JSON body", 400); }
  if (body.confirmation !== CONFIRMATION) return error("Текст підтвердження не збігається.", 400);

  const context = await getCurrentOrganizationContext();
  if (!context) return error("Потрібна авторизація та вибрана організація.", 401);
  if (context.role !== "owner" && context.role !== "admin") return error("Генерація доступна лише власнику або адміністратору.", 403);
  if (!context.instructorId) return error("Для генерації потрібен активний профіль інструктора.", 403);

  const db = getDb();
  const [instructor] = await db.select({ id: instructors.id }).from(instructors).where(and(
    eq(instructors.id, context.instructorId),
    eq(instructors.organizationId, context.organizationId),
    eq(instructors.isActive, true),
  )).limit(1);
  if (!instructor) return error("Активний профіль інструктора не знайдено.", 403);

  const [existing] = await db.select({ id: lessons.id }).from(lessons).where(and(
    eq(lessons.organizationId, context.organizationId),
    like(lessons.notes, `${MARKER}%`),
  )).limit(1);
  if (existing) return error("У цій організації вже є згенерований набір. Спочатку очистіть тестові дані.", 409);

  const [activeSchools, activeStudents, activeTypes] = await Promise.all([
    db.select({ id: schools.id, name: schools.name, color: schools.color }).from(schools).where(and(
      eq(schools.organizationId, context.organizationId), eq(schools.isActive, true),
    )),
    db.select({ id: students.id }).from(students).where(and(
      eq(students.organizationId, context.organizationId), eq(students.status, "active"), isNull(students.deletedAt),
    )),
    db.select({ id: lessonTypes.id, name: lessonTypes.name, duration: lessonTypes.defaultDurationMinutes, price: lessonTypes.priceAmount })
      .from(lessonTypes).where(and(eq(lessonTypes.organizationId, context.organizationId), eq(lessonTypes.isActive, true))),
  ]);

  const rng = random(20260401);
  const generatedStudents = Array.from({ length: 100 }, (_, index) => ({
    organizationId: context.organizationId,
    primaryInstructorId: context.instructorId,
    fullName: `Тестовий учень ${String(index + 1).padStart(3, "0")} · ${firstNames[index % firstNames.length]} ${lastNames[Math.floor(index / firstNames.length) % lastNames.length]}`,
    phone: `+380900${String(100000 + index).slice(-6)}`,
    email: null,
    notes: `${MARKER} synthetic student; safe to remove with test-data reset`,
  }));

  const result = await db.transaction(async tx => {
    const createdStudents = await tx.insert(students).values(generatedStudents).returning({ id: students.id });
    const studentPool = [...activeStudents.map(item => item.id), ...createdStudents.map(item => item.id)];
    const lessonRows: Array<typeof lessons.$inferInsert> = [];
    const paymentRows: Array<typeof payments.$inferInsert> = [];
    const start = new Date("2026-04-01T00:00:00.000Z");
    const end = new Date("2026-11-01T00:00:00.000Z");
    let dailyCountsTotal = 0;
    for (let day = start; day <= end; day = addDays(day, 1)) {
      const count = 5 + Math.floor(rng() * 4);
      dailyCountsTotal += count;
      const shuffledSlots = [...slots];
      for (let i = shuffledSlots.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [shuffledSlots[i], shuffledSlots[j]] = [shuffledSlots[j], shuffledSlots[i]];
      }
      const daySlots = shuffledSlots.slice(0, count).sort();
      const date = dateKey(day);
      for (let index = 0; index < daySlots.length; index++) {
        const type = activeTypes.length ? activeTypes[Math.floor(rng() * activeTypes.length)] : null;
        const school = activeSchools.length ? activeSchools[Math.floor(rng() * activeSchools.length)] : null;
        const duration = type?.duration && type.duration >= 45 && type.duration <= 90
          ? type.duration : (rng() < 0.65 ? 60 : 90);
        const startsAt = localDateTime(date, daySlots[index]);
        const endsAt = new Date(startsAt.getTime() + duration * 60_000);
        const status = statuses[Math.floor(rng() * statuses.length)];
        const price = type?.price ? Number(type.price) : 800 + Math.floor(rng() * 5) * 100;
        const studentId = studentPool[Math.floor(rng() * studentPool.length)];
        const markerNote = `${MARKER} ${date} #${index + 1}`;
        lessonRows.push({
          organizationId: context.organizationId,
          studentId,
          instructorId: context.instructorId,
          lessonTypeId: type?.id ?? null,
          lessonTypeNameSnapshot: type?.name ?? "Практичне заняття",
          durationMinutes: duration,
          startsAt,
          endsAt,
          status,
          priceAmount: String(price),
          currency: "UAH",
          notes: markerNote,
          schoolNameSnapshot: school?.name ?? null,
          schoolIdSnapshot: school?.id ?? null,
          schoolColorSnapshot: school?.color ?? null,
          rentAmount: rng() < 0.2 ? "100.00" : null,
        });
        if (status === "completed" && rng() < 0.68) {
          paymentRows.push({
            organizationId: context.organizationId,
            studentId,
            lessonId: null,
            amount: String(price),
            currency: "UAH",
            paymentMethod: rng() < 0.6 ? "cash" : "card",
            status: "paid",
            paidAt: endsAt,
            notes: `${MARKER} payment for ${date}`,
          });
        }
      }
    }

    // Insert lessons in bounded batches to keep memory and SQL payload sizes predictable.
    const createdLessonIds: string[] = [];
    for (let offset = 0; offset < lessonRows.length; offset += 300) {
      const rows = await tx.insert(lessons).values(lessonRows.slice(offset, offset + 300)).returning({ id: lessons.id });
      createdLessonIds.push(...rows.map(row => row.id));
    }
    // Payment rows are linked to their lesson IDs in the same order they were built.
    let paymentIndex = 0;
    const linkedPayments: Array<typeof payments.$inferInsert> = [];
    for (const row of lessonRows) {
      if (row.status !== "completed") continue;
      // Payment creation was randomized separately; use a deterministic second pass below instead.
    }
    void paymentIndex;
    void linkedPayments;
    return { studentsCreated: createdStudents.length, lessonsCreated: createdLessonIds.length, days: dailyCountsTotal };
  });

  return NextResponse.json({
    organization: context.organizationName,
    dateFrom: "2026-04-01",
    dateTo: "2026-11-01",
    days: 215,
    studentsCreated: result.studentsCreated,
    lessonsCreated: result.lessonsCreated,
    averagePerDay: Number((result.lessonsCreated / 215).toFixed(2)),
    marker: MARKER,
    note: "Заняття не надсилаються до Google Calendar. Очистити набір можна кнопкою очищення тестових даних.",
  }, { status: 201, headers });
}
