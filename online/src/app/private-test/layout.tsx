import type { ReactNode } from "react";

const links = [
  { href: "/private-test", label: "Огляд" },
  { href: "/private-test/schedule#lessons-calendar-title", label: "Календар занять" },
  { href: "/private-test/students", label: "Учні" },
  { href: "/private-test/schedule", label: "Графік роботи" },
];

export default function PrivateTestLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header style={{
        position: "sticky", top: 0, zIndex: 100, width: "100%",
        background: "var(--background, #fff)", borderBottom: "1px solid var(--border, #e5e7eb)",
        boxShadow: "0 2px 10px rgba(16, 24, 40, 0.06)",
      }}>
        <nav aria-label="Основна навігація" style={{
          maxWidth: 1120, margin: "0 auto", padding: "10px 16px",
          display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap",
        }}>
          <a href="/private-test" style={{ fontWeight: 800, color: "var(--foreground, #101828)", textDecoration: "none", marginRight: 8, padding: "8px 4px" }}>
            Instructor Pro
          </a>
          {links.map(link => (
            <a key={link.href} href={link.href} style={{
              display: "inline-flex", alignItems: "center", minHeight: 36,
              padding: "7px 12px", borderRadius: 9, border: "1px solid var(--border, #e5e7eb)",
              color: "var(--foreground, #344054)", background: "var(--card, #fff)",
              fontSize: 14, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap",
            }}>
              {link.label}
            </a>
          ))}
        </nav>
      </header>
      {children}
    </>
  );
}
