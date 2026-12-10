import type { ReactNode } from "react";
import { PrivateTestHeader } from "./private-test-header";

export default function PrivateTestLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PrivateTestHeader />
      {children}
    </>
  );
}
