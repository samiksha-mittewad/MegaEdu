import { PortalEntry } from "../../../portal-entry";
export default async function Page({ searchParams }: { searchParams: Promise<{token?: string; verified?: string}> }) {
  const query = await searchParams;
  return <PortalEntry staff mode="forgot" token={query.token} verified={query.verified === "1"}/>;
}
