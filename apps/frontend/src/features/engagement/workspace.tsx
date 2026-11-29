"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { call, type Portal } from "./client";
import { CommunityAdmin, StudentCommunities, Moderation } from "./communities";
import { Conversations, Support } from "./communications";
import { Publications, AdminPublications, Resources, Preferences } from "./publications";
import { Data, useRecords } from "./ui";

const tabs = {
  admin: ["Overview", "Communities", "Moderation", "Publications", "Resources", "Support"],
  student: ["Communities", "Messages", "Announcements", "Events", "Resources", "Support", "Preferences"],
  counsellor: ["Messages"],
} as const;
export function EngagementWorkspace({ role }: { role: Portal }) {
  const initial = useSearchParams().get("tab");
  const [tab, setTab] = useState<string>(() => tabs[role].find(label => label.toLowerCase() === initial) ?? tabs[role][0]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const refresh = () => setRevision(current => current + 1);
  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true); setNotice(undefined);
    try { await work(); setNotice({ text: message }); refresh(); return true; }
    catch (error) { setNotice({ text: (error as Error).message, error: true }); return false; }
    finally { setBusy(false); }
  }
  const controls = { run, revision, busy };
  const headings = { admin: "Engagement and communication", student: "Community and communication", counsellor: "Student communication" };
  return <div className="crm-workspace">
    <h1>{headings[role]}</h1>
    {tabs[role].length > 1 && <nav className="neet-tabs my-4" aria-label="Engagement sections">{tabs[role].map(name => <button key={name} type="button"
      aria-current={tab === name ? "page" : undefined} onClick={() => setTab(name)}>{name}</button>)}</nav>}
    <div className="action-row my-3"><button type="button" className="button button-outline" onClick={refresh}>Refresh</button>
      {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}</div>
    {tab === "Overview" && <Metrics revision={revision}/>}
    {tab === "Communities" && (role === "admin" ? <CommunityAdmin {...controls}/> : <StudentCommunities {...controls}/>)}
    {tab === "Moderation" && <Moderation {...controls}/>}
    {tab === "Messages" && role !== "admin" && <Conversations role={role} {...controls}/>}
    {tab === "Announcements" && <Publications key="announcements" kind="ANNOUNCEMENT" {...controls}/>}
    {tab === "Events" && <Publications key="events" kind="EVENT" {...controls}/>}
    {tab === "Publications" && <AdminPublications {...controls}/>}
    {tab === "Support" && role !== "counsellor" && <Support role={role} {...controls}/>}
    {tab === "Resources" && role !== "counsellor" && <Resources role={role} {...controls}/>}
    {tab === "Preferences" && <Preferences {...controls}/>}
  </div>;
}

function Metrics({ revision }: { revision: number }) {
  const data = useRecords<{ communities: number; members: number; moderation: number; events: number; tickets: number }>("admin", "/metrics", revision);
  return <Data state={data}>{metrics => <div className="admin-metric-grid">{Object.entries({
    "Active communities": metrics.communities, "Active memberships": metrics.members, "Open reports": metrics.moderation,
    "Upcoming registrations": metrics.events, "Open support tickets": metrics.tickets,
  }).map(([label, count]) => <article key={label}><h2>{label}</h2><strong>{count}</strong></article>)}</div>}</Data>;
}

export function ResourceBookmark({ resourceId }: { resourceId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return <><button type="button" className="text-action" disabled={busy} onClick={async () => {
    setBusy(true);
    try { await call("student", "/bookmarks/" + resourceId, "PUT", { save: true }); setMessage("Resource saved."); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  }}>Save resource</button>{message && <p role="status">{message}</p>}</>;
}
