import { useState } from "react";
import { createRoot } from "react-dom/client";
import WorkProcessAdminPanel, { type WorkProcessRefreshControl } from "../../app/work-process-admin-panel";

function Harness() {
  const [refreshControl, setRefreshControl] = useState<WorkProcessRefreshControl | null>(null);
  return <>
    <button type="button" disabled={refreshControl?.loading ?? true} onClick={() => refreshControl?.refresh()}>Atualizar propostas</button>
    <WorkProcessAdminPanel onRefreshControlChange={setRefreshControl} />
  </>;
}

createRoot(document.getElementById("root")!).render(<Harness />);
