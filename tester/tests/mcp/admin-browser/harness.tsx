import { useState } from "react";
import { createRoot } from "react-dom/client";
import FeedbackAdminPanel, { type FeedbackRefreshControl } from "../../../../mcp/movidesk/app/feedback-admin-panel";
import WorkProcessAdminPanel, { type WorkProcessRefreshControl } from "../../../../mcp/movidesk/app/work-process-admin-panel";
import UserAdminPanel from "../../../../mcp/movidesk/app/user-admin-panel";

if (new URLSearchParams(window.location.search).get("panel") === "usage") {
  void import("../../../../mcp/movidesk/app/globals.css");
}

function Harness() {
  const [refreshControl, setRefreshControl] = useState<WorkProcessRefreshControl | FeedbackRefreshControl | null>(null);
  if (new URLSearchParams(window.location.search).get("panel") === "usage") return <main className="shell admin-shell"><section className="card admin-card"><UserAdminPanel /></section></main>;
  if (new URLSearchParams(window.location.search).get("panel") === "feedback") return <>
    <button type="button" disabled={refreshControl?.loading ?? true} onClick={() => refreshControl?.refresh()}>Atualizar feedback</button>
    <FeedbackAdminPanel onRefreshControlChange={setRefreshControl} />
  </>;
  return <>
    <button type="button" disabled={refreshControl?.loading ?? true} onClick={() => refreshControl?.refresh()}>Atualizar propostas</button>
    <WorkProcessAdminPanel onRefreshControlChange={setRefreshControl} />
  </>;
}

createRoot(document.getElementById("root")!).render(<Harness />);
