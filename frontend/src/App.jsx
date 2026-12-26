import { Navigate, Route, Routes } from "react-router-dom";
import DashboardLayout from "./layouts/DashboardLayout.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import AgentBuilder from "./pages/AgentBuilder.jsx";
import InboundAgent from "./pages/InboundAgent.jsx";
import OutboundAgent from "./pages/OutboundAgent.jsx";
import CallHistory from "./pages/CallHistory.jsx";
import Settings from "./pages/Settings.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<DashboardLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/agents" element={<AgentBuilder />} />
        <Route path="/inbound" element={<InboundAgent />} />
        <Route path="/outbound" element={<OutboundAgent />} />
        <Route path="/calls" element={<CallHistory />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
