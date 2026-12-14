import { useState } from "react";
import { createRoot } from "react-dom/client";
import FeedbackAdminPanel, { type FeedbackRefreshControl } from "../../app/feedback-admin-panel";
import WorkProcessAdminPanel, { type WorkProcessRefreshControl } from "../../app/work-process-admin-panel";

function Harness() {
  const [refreshControl, setRefreshControl] = useState<WorkProcessRefreshControl | FeedbackRefreshControl | null>(null);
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
