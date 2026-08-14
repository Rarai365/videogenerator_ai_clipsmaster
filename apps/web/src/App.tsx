import type { ReactNode } from "react";
import { Routes, Route } from "react-router-dom";
import { LandingPage } from "./pages/LandingPage";
import { RegisterPage } from "./pages/RegisterPage";
import { LoginPage } from "./pages/LoginPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { DashboardPage } from "./pages/DashboardPage";
import { UploadPage } from "./pages/UploadPage";
import { ProcessingPage } from "./pages/ProcessingPage";
import { ClipLibraryPage } from "./pages/ClipLibraryPage";
import { ClipEditorPage } from "./pages/ClipEditorPage";
import { ExportPage } from "./pages/ExportPage";
import { PublishingPage } from "./pages/PublishingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SubscriptionPage } from "./pages/SubscriptionPage";
import { AdminPage } from "./pages/admin/AdminPage";
import { ProtectedRoute, AdminRoute } from "./components/ProtectedRoute";
import { AppShell } from "./components/AppShell";

function Protected({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        }
      />

      <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
      <Route path="/upload" element={<Protected><UploadPage /></Protected>} />
      <Route path="/videos/:videoId/processing" element={<Protected><ProcessingPage /></Protected>} />
      <Route path="/clips" element={<Protected><ClipLibraryPage /></Protected>} />
      <Route path="/clips/:clipId/editor" element={<Protected><ClipEditorPage /></Protected>} />
      <Route path="/clips/:clipId/export" element={<Protected><ExportPage /></Protected>} />
      <Route path="/publish" element={<Protected><PublishingPage /></Protected>} />
      <Route path="/settings" element={<Protected><SettingsPage /></Protected>} />
      <Route path="/subscription" element={<Protected><SubscriptionPage /></Protected>} />

      <Route
        path="/admin/*"
        element={
          <AdminRoute>
            <AppShell>
              <AdminPage />
            </AppShell>
          </AdminRoute>
        }
      />

      <Route path="*" element={<LandingPage />} />
    </Routes>
  );
}
