import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { InviteAcceptClient } from "./invite-accept-client";

export default async function InviteAcceptPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token ?? "";
  const validToken = /^[A-Za-z0-9_-]{32,128}$/.test(token);
  const session = await getServerSession(authOptions);

  if (!validToken) {
    return <InviteAcceptClient token="" authenticated={Boolean(session?.user?.id)} />;
  }

  return (
    <InviteAcceptClient
      token={token}
      authenticated={Boolean(session?.user?.id && session?.user?.email)}
    />
  );
}
