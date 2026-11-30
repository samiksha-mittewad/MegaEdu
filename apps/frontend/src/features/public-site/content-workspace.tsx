"use client";

import { useState } from "react";
import { PublicationEditor } from "./editor";
import { SiteEditor } from "@/app/admin/site-editor";
import { MediaLibrary } from "./media-library";

export function ContentWorkspace() {
  const [section, setSection] = useState("pages");
  return <>
    <nav className="neet-tabs mb-4" aria-label="Website content sections">
      <button type="button" aria-pressed={section === "pages"} onClick={() => setSection("pages")}>Website pages</button>
      <button type="button" aria-pressed={section === "business"} onClick={() => setSection("business")}>Business and contact</button>
      <button type="button" aria-pressed={section === "photos"} onClick={() => setSection("photos")}>Photos and achievements</button>
    </nav>
    {section === "business" ? <><h1>Website content</h1><SiteEditor/></> : section === "photos" ? <><h1>Photos and achievements</h1><p>Uploads and drafts stay private until an owner approves and publishes them.</p><MediaLibrary/></> : <PublicationEditor/>}
  </>;
}
