import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getAvailableOrganizationsForCurrentUser, getCurrentOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import {
  auditLogs,
  bookingRequests,
  courseTemplates,
  googleOAuthTransactions,
  lessonCalendarSync,
  lessonTypes,
  lessons,
  mobileSyncMappings,
  organizationInvites,
  payments,
  scheduleIntervals,
  scheduleOverrideIntervals,
  scheduleOverrides,
  studentCourses,
  students,
  syncRecords,
  weeklySchedules,
} from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONFIRMATION = "ОЧИСТИТИ ТЕСТОВІ ДАНІ";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function deleteOrganizationRows(tx: any, table: any, organizationId: string) {
  const deleted = await tx.delete(table)
    .where(eq(table.organizationId, organizationId))
    .returning({ id: table.id });
  return deleted.length as number;
}

export async function POST(request: Request) {
  // A deliberate environment opt-in is required. Do not enable this on Production.
  if (process.env.ENABLE_TEST_DATA_RESET !== "true") return error("Test data reset is disabled", 404);
  if (!sameOrigin(request)) return error("Invalid request origin", 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("Invalid JSON body", 400);
  }
  if (!body || typeof body !== "object" || (body as Record<string, unknown>).confirmation !== CONFIRMATION) {
    return error("Confirmation text does not match", 400);
  }

  const context = await getCurrentOrganizationContext();
  const organizations = await getAvailableOrganizationsForCurrentUser();
  if (!context || organizations.length === 0) return error("Unauthorized", 401);
  // The reset spans every organization visible to this account. Require owner/admin
  // rights in all of them; never partially reset organizations where the caller is an instructor.
  if (organizations.some(item => item.role !== "owner" && item.role !== "admin")) {
    return error("Owner or admin access is required in every connected organization", 403);
  }

  const db = getDb();
  const result: { organizationId: string; organizationName: string; removed: Record<string, number>; total: number }[] = [];

  try {
    await db.transaction(async tx => {
      for (const organization of organizations) {
        const removed: Record<string, number> = {};
        const deletionOrder: [string, any][] = [
          ["lessonCalendarSync", lessonCalendarSync],
          ["payments", payments],
          ["bookingRequests", bookingRequests],
          ["lessons", lessons],
          ["studentCourses", studentCourses],
          ["students", students],
          ["courseTemplates", courseTemplates],
          ["lessonTypes", lessonTypes],
          ["mobileSyncMappings", mobileSyncMappings],
          ["scheduleOverrideIntervals", scheduleOverrideIntervals],
          ["scheduleOverrides", scheduleOverrides],
          ["scheduleIntervals", scheduleIntervals],
          ["weeklySchedules", weeklySchedules],
          ["syncRecords", syncRecords],
          ["organizationInvites", organizationInvites],
          ["googleOAuthTransactions", googleOAuthTransactions],
          ["auditLogs", auditLogs],
        ];

        for (const [name, table] of deletionOrder) {
          removed[name] = await deleteOrganizationRows(tx, table, organization.organizationId);
        }

        // Keep a durable audit marker for the reset itself.
        await tx.insert(auditLogs).values({
          organizationId: organization.organizationId,
          actorUserId: context.userId,
          action: "test_data_reset",
          entityType: "organization",
          entityId: organization.organizationId,
          details: { removed },
        });

        result.push({
          organizationId: organization.organizationId,
          organizationName: organization.organizationName,
          removed,
          total: Object.values(removed).reduce((sum, count) => sum + count, 0),
        });
      }
    });
  } catch (cause) {
    console.error("Test data reset failed", cause);
    return error("Не вдалося очистити тестові дані. Жодні часткові зміни не збережено.", 500);
  }

  return NextResponse.json({
    organizationsReset: result.length,
    totalRemoved: result.reduce((sum, item) => sum + item.total, 0),
    organizations: result,
    preserved: ["облікові записи", "організації", "школи та філії", "членства й профілі інструкторів", "підключення Google Calendar", "налаштування кольорів філій"],
  }, { headers });
}
