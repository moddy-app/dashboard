import { matchRoutes, useLocation } from "react-router-dom"

import { dashboardRoutes } from "@/dashboard-routes"
import { HomePage } from "@/pages/HomePage"
import { NotFoundPage } from "@/pages/NotFoundPage"

/** Le dashboard, ou la page 404 si aucune de ses pages ne répond à cette adresse. */
export function DashboardRoot() {
  const location = useLocation()
  return matchRoutes(dashboardRoutes, location) ? <HomePage /> : <NotFoundPage />
}
