import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { getRequestOrganizationContext } from "@/lib/organization-context";
import { getDb } from "@/lib/db";
import { organizations, lessonTypes, courseTemplates, instructors } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status, headers });
const sameOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
};
async function admin(request: Request) {
  const context = await getRequestOrganizationContext(request);
  if (!context) return { response: fail("Потрібно увійти в систему.", 401) } as const;
  if (context.role !== "owner" && context.role !== "admin") return { response: fail("Недостатньо прав.", 403) } as const;
  return { context } as const;
}
export async function GET(request: Request) {
  const auth = await admin(request);
  if ("response" in auth) return auth.response;
  const db = getDb();
  const [org] = await db.select({
    name: organizations.name, slug: organizations.publicSlug, pagePublished: organizations.publicPagePublished,
    enabled: organizations.publicBookingEnabled,
    bookingHeaderEnabled: organizations.publicBookingHeaderEnabled,
    bookingInlineEnabled: organizations.publicBookingInlineEnabled,
    description: organizations.publicDescription, phone: organizations.publicPhone, contactName: organizations.publicContactName, instagram: organizations.publicInstagram,
    privacyPolicyUrl: organizations.publicPrivacyPolicyUrl, accentColor: organizations.publicAccentColor,
    theme: organizations.publicTheme,
  }).from(organizations).where(eq(organizations.id, auth.context.organizationId)).limit(1);
  const [lessons, courses, teachers] = await Promise.all([
    db.select({ id: lessonTypes.id, name: lessonTypes.name, active: lessonTypes.isActive, public: lessonTypes.publicBookingEnabled })
      .from(lessonTypes).where(eq(lessonTypes.organizationId, auth.context.organizationId)).orderBy(asc(lessonTypes.name)),
    db.select({ id: courseTemplates.id, name: courseTemplates.name, active: courseTemplates.isActive, public: courseTemplates.publicBookingEnabled })
      .from(courseTemplates).where(eq(courseTemplates.organizationId, auth.context.organizationId)).orderBy(asc(courseTemplates.name)),
    db.select({ id: instructors.id, name: instructors.displayName, active: instructors.isActive, public: instructors.publicBookingEnabled, publicName: instructors.publicName, publicInstagram: instructors.publicInstagram })
      .from(instructors).where(eq(instructors.organizationId, auth.context.organizationId)).orderBy(asc(instructors.displayName)),
  ]);
  return NextResponse.json({ settings: org, lessons, courses, instructors: teachers }, { headers });
}
export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return fail("Некоректне джерело запиту.", 403);
  const auth = await admin(request);
  if ("response" in auth) return auth.response;
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return fail("Некоректні дані."); }
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  const enabled = body.enabled === true;
  const pagePublished = body.pagePublished === true;
  const bookingHeaderEnabled = body.bookingHeaderEnabled === true;
  const bookingInlineEnabled = body.bookingInlineEnabled === true;
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const contactName = typeof body.contactName === "string" ? body.contactName.trim() : "";
  if (contactName.length > 120) return fail("Ім’я контактної особи має містити не більше 120 символів.");
  const instagram = typeof body.instagram === "string" ? body.instagram.trim() : "";
  if (instagram && !/^(?:@?[A-Za-z0-9._]{1,30}|https:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?(?:\?.*)?)$/.test(instagram)) return fail("Вкажіть Instagram-ім’я або посилання на профіль Instagram.");
  const privacy = typeof body.privacyPolicyUrl === "string" ? body.privacyPolicyUrl.trim() : "";
  const accentColor = typeof body.accentColor === "string" ? body.accentColor : "#2563eb";
  const theme = body.theme;
  if (slug && !/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/.test(slug)) return fail("Адреса має містити 3–60 символів: латинські літери, цифри та дефіс.");
  if ((enabled || pagePublished) && !slug) return fail("Для публікації сторінки або онлайн-запису вкажіть адресу сторінки.");
  if (enabled && !privacy) return fail("Для онлайн-запису вкажіть політику конфіденційності.");
  if (typeof body.bookingHeaderEnabled !== "boolean" || typeof body.bookingInlineEnabled !== "boolean") return fail("Перевірте налаштування розміщення онлайн-запису.");
  if (privacy) {
    try { if (new URL(privacy).protocol !== "https:") return fail("Посилання на політику має починатися з https://"); }
    catch { return fail("Вкажіть коректне посилання на політику конфіденційності."); }
  }
  if (!/^#[0-9a-f]{6}$/i.test(accentColor) || !["system", "light", "dark"].includes(String(theme))) return fail("Перевірте колір або тему.");
  const instructorProfiles = Array.isArray(body.instructors) ? body.instructors : [];
  for (const entry of instructorProfiles) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as { id?: unknown; publicName?: unknown; publicInstagram?: unknown };
    if (typeof item.id !== "string") continue;
    const publicName = typeof item.publicName === "string" ? item.publicName.trim() : "";
    const publicInstagram = typeof item.publicInstagram === "string" ? item.publicInstagram.trim() : "";
    if (publicName.length > 120) return fail("Публічне ім’я інструктора має містити не більше 120 символів.");
    if (publicInstagram && !/^(?:@?[A-Za-z0-9._]{1,30}|https:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?(?:\?.*)?)$/.test(publicInstagram)) return fail("Вкажіть Instagram-ім’я або посилання на профіль інструктора.");
  }
  const db = getDb();
  try {
    await db.transaction(async tx => {
      const [duplicate] = slug ? await tx.select({ id: organizations.id }).from(organizations)
        .where(and(eq(organizations.publicSlug, slug))).limit(1) : [];
      if (duplicate && duplicate.id !== auth.context.organizationId) throw new Error("Ця адреса вже використовується іншою школою.");
      await tx.update(organizations).set({
        publicSlug: slug || null, publicPagePublished: pagePublished,
        publicBookingEnabled: enabled,
        publicBookingHeaderEnabled: bookingHeaderEnabled,
        publicBookingInlineEnabled: bookingInlineEnabled,
        publicDescription: description || null, publicPhone: phone || null, publicContactName: contactName || null, publicInstagram: instagram || null,
        publicPrivacyPolicyUrl: privacy || null, publicAccentColor: accentColor, publicTheme: String(theme),
        updatedAt: new Date(),
      }).where(eq(organizations.id, auth.context.organizationId));
      if (Array.isArray(body.lessons)) for (const entry of body.lessons) {
        if (entry && typeof entry === "object" && typeof (entry as {id?:unknown}).id === "string" && typeof (entry as {public?:unknown}).public === "boolean") {
          const item = entry as {id:string; public:boolean};
          await tx.update(lessonTypes).set({ publicBookingEnabled: item.public }).where(and(eq(lessonTypes.id, item.id), eq(lessonTypes.organizationId, auth.context.organizationId)));
        }
      }
      if (Array.isArray(body.courses)) for (const entry of body.courses) {
        if (entry && typeof entry === "object" && typeof (entry as {id?:unknown}).id === "string" && typeof (entry as {public?:unknown}).public === "boolean") {
          const item = entry as {id:string; public:boolean};
          await tx.update(courseTemplates).set({ publicBookingEnabled: item.public }).where(and(eq(courseTemplates.id, item.id), eq(courseTemplates.organizationId, auth.context.organizationId)));
        }
      }
      for (const entry of instructorProfiles) {
        if (entry && typeof entry === "object" && typeof (entry as {id?:unknown}).id === "string") {
          const item = entry as {id:string; public?:unknown; publicName?:unknown; publicInstagram?:unknown};
          const updates: { publicBookingEnabled?: boolean; publicName?: string | null; publicInstagram?: string | null; updatedAt?: Date } = {};
          if (typeof item.public === "boolean") updates.publicBookingEnabled = item.public;
          if (typeof item.publicName === "string") updates.publicName = item.publicName.trim() || null;
          if (typeof item.publicInstagram === "string") updates.publicInstagram = item.publicInstagram.trim() || null;
          if (Object.keys(updates).length) {
            updates.updatedAt = new Date();
            await tx.update(instructors).set(updates).where(and(eq(instructors.id, item.id), eq(instructors.organizationId, auth.context.organizationId)));
          }
        }
      }
    });
  } catch (cause) {
    return fail(cause instanceof Error ? cause.message : "Не вдалося зберегти налаштування.", 409);
  }
  return NextResponse.json({ ok: true }, { headers });
}
