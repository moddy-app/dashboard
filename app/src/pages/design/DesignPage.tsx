import { useSearchParams } from "react-router-dom"

import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { GuildContext, type GuildContextValue } from "@/contexts/GuildContext"
import type { Channel, Role } from "@/types/api"
import { CollectionSample, EditorSample } from "@/pages/design/samples/collection"
import { CatalogSample, LauncherSample, StandingSample, ListSample, ReaderSample, SplitSample } from "@/pages/design/samples/data"
import { HierarchySample } from "@/pages/design/samples/hierarchy"
import { SettingsSample } from "@/pages/design/samples/settings"
import { StatesSample } from "@/pages/design/samples/states"
import { DocumentSample } from "@/pages/design/samples/document"
import { SurveySample } from "@/pages/design/samples/survey"
import { WindowSample } from "@/pages/design/samples/window"

// Galerie du kit (`/design`) : outil interne, données fictives, non traduit.
// Le cadre reproduit celui de DashboardPage ; les exemples n'utilisent que le kit.

const channel = (id: string, name: string, position: number): Channel => ({
  id, name, position, type: 0, parent_id: null, permission_overwrites: [], topic: null,
})
const role = (id: string, name: string, color: number, position: number): Role => ({
  id, name, color, position, permissions: "0", mentionable: false, managed: false, hoist: false,
})

const GUILD = {
  channels: [channel("11", "vérification", 0), channel("12", "bienvenue", 1), channel("13", "discussion", 2), channel("14", "logs-serveur", 3)],
  roles: [role("21", "Non vérifié", 0x8b9499, 1), role("22", "Membre", 0x3498db, 2), role("23", "Modérateur", 0x2ecc71, 3), role("24", "Administrateur", 0xe74c3c, 4)],
  modules: {},
  guilds: [],
  isGuildReady: true,
} as unknown as GuildContextValue

const PAGES = [
  { id: "settings", label: "Réglages" },
  { id: "collection", label: "Collection" },
  { id: "editor", label: "Édition" },
  { id: "document", label: "Document" },
  { id: "list", label: "Liste" },
  { id: "split", label: "Liste et dossier" },
  { id: "catalog", label: "Catalogue" },
  { id: "launcher", label: "Accueil" },
  { id: "standing", label: "Situation" },
  { id: "reader", label: "Lecture" },
  { id: "window", label: "Paramètres" },
  { id: "hierarchy", label: "Organigramme" },
  { id: "survey", label: "Formulaire" },
  { id: "states", label: "États" },
]

export function DesignPage() {
  const [params, setParams] = useSearchParams()
  const { theme, setTheme } = useTheme()
  const current = PAGES.find((p) => p.id === params.get("page")) ?? PAGES[0]
  const open = (page: string) => setParams({ page })

  return (
    <GuildContext.Provider value={GUILD}>
      <div className="flex h-dvh flex-col overflow-hidden">
        <SidebarProvider className="min-h-0 flex-1">
          <Sidebar>
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>Types de page</SidebarGroupLabel>
                <SidebarMenu>
                  {PAGES.map((p) => (
                    <SidebarMenuItem key={p.id}>
                      <SidebarMenuButton isActive={p.id === current.id} onClick={() => open(p.id)}>
                        {p.label}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
            </SidebarContent>
            <SidebarFooter>
              <Button variant="outline" size="sm" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                Changer de thème
              </Button>
            </SidebarFooter>
          </Sidebar>
          <SidebarInset className="overflow-hidden">
            <header data-frame className="flex h-11 shrink-0 items-center gap-2 bg-background px-4">
              <SidebarTrigger className="-ml-1" />
              <span className="text-sm">{current.label}</span>
            </header>
            <div className="flex min-h-0 flex-1 flex-col">
              {current.id === "settings" && <SettingsSample />}
              {current.id === "collection" && <CollectionSample onOpen={() => open("editor")} />}
              {current.id === "editor" && <EditorSample />}
              {current.id === "document" && <DocumentSample />}
              {current.id === "list" && <ListSample />}
              {current.id === "split" && <SplitSample />}
              {current.id === "catalog" && <CatalogSample />}
              {current.id === "launcher" && <LauncherSample />}
              {current.id === "standing" && <StandingSample />}
              {current.id === "reader" && <ReaderSample />}
              {current.id === "window" && <WindowSample onClose={() => open("settings")} />}
              {current.id === "survey" && <SurveySample />}
              {current.id === "states" && <StatesSample />}
              {current.id === "hierarchy" && <HierarchySample />}
            </div>
          </SidebarInset>
        </SidebarProvider>
      </div>
    </GuildContext.Provider>
  )
}
