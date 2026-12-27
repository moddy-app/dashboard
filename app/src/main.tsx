import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { createBrowserRouter, RouterProvider } from "react-router-dom"
import * as Sentry from "@sentry/react"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Toaster } from "@/components/ui/sonner"
import { ThemeProvider } from "@/components/theme-provider"

import "./index.css"
import "./i18n"

import { DebugPage } from "@/pages/DebugPage"
import { DesignPage } from "@/pages/design/DesignPage"
import { DashboardRoot } from "@/pages/DashboardRoot"
import { TranscriptPage } from "@/pages/TranscriptPage"
import { RecruitmentStandalonePage } from "@/pages/RecruitmentPage"
import { applyDisplay, getPreferences } from "@/lib/preferences"
import { JobPage } from "@/pages/JobPage"
import { RouteError } from "@/components/route-error"

Sentry.init({
  dsn: "https://68314945d5389aff0aae69966e2e46fb@o4510617959202816.ingest.de.sentry.io/4510875563196496",
  sendDefaultPii: true,
  // Paramètres → Confidentialité. `beforeSend` couvre un refus donné en cours de session.
  enabled: getPreferences().errorReports !== false,
  beforeSend: (event) => (getPreferences().errorReports === false ? null : event),
})

applyDisplay()

// createBrowserRouter (data router) : requis par useBlocker
const router = createBrowserRouter([
  {
    // Le dashboard affiche lui-même ses pages, une par onglet ouvert
    // (`components/workspace`) : leurs routes sont dans `dashboard-routes.tsx`.
    path: "/*",
    element: <DashboardRoot />,
    errorElement: <RouteError />,
  },
  // Hors du châssis : le lien d'archive est donné au salon de journal **et** au
  // DM de fermeture, donc à quelqu'un qui n'administre peut-être aucun serveur.
  { path: "/transcripts/:key", element: <TranscriptPage />, errorElement: <RouteError /> },
  // Hors du châssis aussi : un recruteur ne gère pas forcément le serveur.
  {
    path: "/recruitment/:guildId/:applicationId?",
    element: <RecruitmentStandalonePage />,
    errorElement: <RouteError />,
  },
  // Formulaire de candidature : le candidat ne gère pas le serveur.
  { path: "/job/:guildId/:slug/:userId", element: <JobPage />, errorElement: <RouteError /> },
  // Galerie du kit de page (docs/design-system.md) : données fictives.
  { path: "/design", element: <DesignPage />, errorElement: <RouteError /> },
  { path: "/debug", element: <DebugPage />, errorElement: <RouteError /> },
])

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider defaultTheme="system">
      <TooltipProvider>
        <RouterProvider router={router} />
        <Toaster position="bottom-right" richColors />
      </TooltipProvider>
    </ThemeProvider>
  </StrictMode>
)
