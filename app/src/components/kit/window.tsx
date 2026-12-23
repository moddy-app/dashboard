import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Sidebar, SidebarContent, SidebarGroup, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { BackIcon, OpenRowIcon } from "@/components/kit/icons"
import { InModal } from "@/components/kit/quiet"
import type { KitIcon } from "@/components/kit/types"
import { useIsMobile } from "@/hooks/use-mobile"

interface SettingsWindowProps {
  title: string
  sections: { id: string; label: string; icon: KitIcon }[]
  /** Section affichée. `null` : la première, ou la liste des sections sur téléphone. */
  current: string | null
  onCurrentChange: (id: string | null) => void
  onClose: () => void
  /** Contenu de la section : des `<ModalFields>`. */
  children: (id: string) => ReactNode
}

/**
 * Les réglages de la personne, qu'on ouvre de partout sans quitter sa page : les
 * sections à gauche, une seule à la fois à droite. Sur téléphone, la liste d'abord,
 * puis la section avec un retour. Les réglages d'un serveur ont leurs pages.
 */
export function SettingsWindow({ title, sections, current, onCurrentChange, onClose, children }: SettingsWindowProps) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const known = sections.find((s) => s.id === current)
  const shown = known ?? (isMobile ? null : sections[0])

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-kit-modal
        aria-describedby={undefined}
        // Hauteur fixe : passer d'une section à l'autre ne fait pas bouger la fenêtre.
        className="flex h-[min(600px,calc(var(--app-height,100dvh)-2rem))] gap-0 overflow-hidden rounded-3xl bg-background p-0 md:max-w-[860px]"
      >
        {(!isMobile || !shown) && (
          <Sidebar collapsible="none" className="w-full shrink-0 md:w-60">
            {isMobile && <DialogTitle className="px-5 pt-5 pb-2 leading-6">{title}</DialogTitle>}
            <SidebarContent>
              <SidebarGroup className="p-3">
                <nav aria-label={title}>
                  <SidebarMenu>
                    {sections.map(({ id, label, icon: Icon }) => (
                      <SidebarMenuItem key={id}>
                        <SidebarMenuButton
                          isActive={id === shown?.id}
                          aria-current={id === shown?.id ? "page" : undefined}
                          onClick={() => onCurrentChange(id)}
                        >
                          <Icon />
                          <span>{label}</span>
                          {isMobile && <OpenRowIcon className="ml-auto" />}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </nav>
              </SidebarGroup>
            </SidebarContent>
          </Sidebar>
        )}
        {shown && (
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-15 shrink-0 items-center gap-1 pr-14 pl-4 md:pl-8">
              {isMobile && (
                <Button type="button" variant="ghost" size="icon-sm" className="-ml-2" onClick={() => onCurrentChange(null)} aria-label={t("kit.back")}>
                  <BackIcon />
                </Button>
              )}
              <DialogTitle className="flex min-w-0 items-center gap-2 leading-6">
                {!isMobile && (
                  <>
                    <span className="font-normal text-muted-foreground">{title}</span>
                    <OpenRowIcon aria-hidden className="size-3.5 shrink-0 opacity-60" />
                  </>
                )}
                <span className="truncate">{shown.label}</span>
              </DialogTitle>
            </div>
            {/* La clé remet le défilement en haut et rejoue le fondu à chaque section. */}
            <div
              key={shown.id}
              className="flex min-h-0 flex-1 animate-in flex-col gap-4 overflow-y-auto px-4 pt-0.5 pb-6 duration-200 fade-in-0 motion-reduce:animate-none"
            >
              <InModal value={true}>{children(shown.id)}</InModal>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
