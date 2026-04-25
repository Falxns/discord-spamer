import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { InteractionsPage } from "./pages/InteractionsPage";
import { MessagePage } from "./pages/MessagePage";
import { RawGetPage } from "./pages/RawGetPage";
import { SchedulerPage } from "./pages/SchedulerPage";
import { SettingsPage } from "./pages/SettingsPage";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<InteractionsPage />} />
        <Route path="scheduler" element={<SchedulerPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="message" element={<MessagePage />} />
        <Route path="raw" element={<RawGetPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
