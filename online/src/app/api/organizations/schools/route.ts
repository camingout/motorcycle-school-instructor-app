import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { organizations, schools } from "@/lib/db/schema";
import { requireOrganizationContext } from "@/lib/organization-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

/** Lists the main school and all branches in the active organization. */
export async function GET() {
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  const rows = await getDb().select({
    id: schools.id,
    name: schools.name,
    color: schools.color,
    isActive: schools.isActive,
    createdAt: schools.createdAt,
  }).from(schools).where(eq(schools.organizationId, context.organizationId))
    .orderBy(asc(schools.createdAt), asc(schools.name));

  return NextResponse.json({
    schools: rows.map((school, index) => ({ ...school, kind: index === 0 ? "main" : "branch" })),
  }, { headers });
}

/** Creates a branch using a short subname; the organization name stays canonical. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return error("Invalid request origin", 403);
  const context = await requireOrganizationContext(["owner", "admin"]);
  if (!context) return error("Organization administrator access required", 403);

  let body: unknown;
  try { body = await request.json(); }
  catch { return error("Invalid JSON body", 400); }

  const subname = typeof body === "object" && body !== null && "subname" in body
    ? (body as { subname?: unknown }).subname
    : null;
  if (typeof subname !== "string" || !subname.trim() || subname.trim().length > 100) {
    return error("Назва філії має містити від 1 до 100 символів.", 400);
  }

  const db = getDb();
  const [organization] = await db.select({ name: organizations.name }).from(organizations)
    .where(eq(organizations.id, context.organizationId)).limit(1);
  if (!organization) return error("Organization not found", 404);

  const fullName = `${organization.name} — ${subname.trim()}`;
  try {
    const [school] = await db.insert(schools).values({
      organizationId: context.organizationId,
      name: fullName,
      color: "#64748B",
      isActive: true,
    }).returning({
      id: schools.id,
      name: schools.name,
      color: schools.color,
      isActive: schools.isActive,
      createdAt: schools.createdAt,
    });
    return NextResponse.json({ school: { ...school, kind: "branch" } }, { status: 201, headers });
  } catch (cause) {
    console.error("[organization-schools] branch creation failed", cause);
    return error("Філія з такою назвою вже існує або її не вдалося створити.", 409);
  }
}
