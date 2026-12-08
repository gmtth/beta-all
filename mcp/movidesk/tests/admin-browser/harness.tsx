import React from "react";
import { createRoot } from "react-dom/client";
import WorkProcessAdminPanel from "../../app/work-process-admin-panel";

createRoot(document.getElementById("root")!).render(<WorkProcessAdminPanel onRefreshControlChange={() => {}} />);
