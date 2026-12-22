import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { PersonAvatar } from "@/components/kit/elements"
import { CollapseIcon, ExternalIcon, FileIcon } from "@/components/kit/icons"
import type { KitPerson } from "@/components/kit/types"
import { cn } from "@/lib/utils"

/** Images d'une preuve : la vignette s'ouvre en grand. */
function Images({ urls, single }: { urls: string[]; single?: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<string | null>(null)
  return (
    <>
      <div className={cn(single ? "flex" : "grid grid-cols-3 gap-2 @[480px]/detail:grid-cols-4")}>
        {urls.map((url) => (
          <button
            key={url}
            type="button"
            onClick={() => setOpen(url)}
            aria-label={t("kit.openImage")}
            className={cn("overflow-hidden rounded-xl bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring/50", single && "flex w-full justify-center")}
          >
            <img
              src={url}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className={single ? "max-h-72 max-w-full object-contain" : "aspect-square w-full object-cover"}
            />
          </button>
        ))}
      </div>
      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="p-2 sm:max-w-3xl">
          <DialogTitle className="sr-only">{t("kit.openImage")}</DialogTitle>
          {open && <img src={open} alt="" referrerPolicy="no-referrer" className="max-h-[85vh] w-full rounded-2xl object-contain" />}
        </DialogContent>
      </Dialog>
    </>
  )
}

function OutLink({ href, label }: { href: string; label: string }) {
  return (
    <Button variant="ghost" size="xs" asChild className="font-normal text-muted-foreground">
      <a href={href} target="_blank" rel="noopener noreferrer">
        {label}
        <ExternalIcon data-icon="inline-end" />
      </a>
    </Button>
  )
}

interface QuoteCardProps {
  /** Auteur du message cité. */
  person: KitPerson
  meta: string
  text?: string | null
  /** Quand il n'y a pas de texte. */
  emptyText: string
  images?: string[]
  /** Ce qui explique la preuve : « Infraction », « Raison ». */
  details?: { label: string; value: string }[]
  /** Qui l'a ajoutée. */
  source?: string
  link?: { label: string; href: string }
  /** Messages autour, repliés : une `<Timeline>`. */
  context?: { label: string; children: ReactNode }
}

/** Message cité comme preuve, avec ce qui l'explique. */
export function QuoteCard({ person, meta, text, emptyText, images, details, source, link, context }: QuoteCardProps) {
  return (
    <Card className="gap-3 p-4 shadow-xs ring-0">
      <div className="flex items-center gap-2">
        <PersonAvatar {...person} />
        <span className="min-w-0 flex-1 truncate font-medium">{person.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{meta}</span>
      </div>
      {(text || !images?.length) && (
        <p className={cn("text-base leading-6 wrap-break-word whitespace-pre-wrap", !text && "text-muted-foreground")}>{text || emptyText}</p>
      )}
      {images && images.length > 0 && <Images urls={images} />}
      {details && details.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t pt-3">
          {details.map((d) => (
            <div key={d.label} className="contents">
              <dt className="text-muted-foreground">{d.label}</dt>
              <dd className="wrap-break-word">{d.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(source || link || context) && (
        <Collapsible className="-mb-1 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-1">
            {source && <span className="mr-auto min-w-0 truncate text-xs text-muted-foreground">{source}</span>}
            {context && (
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="xs" className="group -ml-2.5 font-normal text-muted-foreground">
                  {context.label}
                  <CollapseIcon data-icon="inline-end" className="group-data-[state=open]:rotate-180" />
                </Button>
              </CollapsibleTrigger>
            )}
            {link && <OutLink {...link} />}
          </div>
          {context && <CollapsibleContent className="pb-1">{context.children}</CollapsibleContent>}
        </Collapsible>
      )}
    </Card>
  )
}

interface MediaCardProps {
  kind: "image" | "video" | "file"
  url: string
  /** « Image ajoutée par nox ». */
  label: string
  meta: string
  openLabel: string
}

export function MediaCard({ kind, url, label, meta, openLabel }: MediaCardProps) {
  return (
    <Card className="gap-3 p-4 shadow-xs ring-0">
      {kind === "image" && <Images urls={[url]} single />}
      {kind === "video" && <video src={url} controls className="max-h-72 w-full rounded-xl bg-muted" />}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {kind === "file" && <FileIcon aria-hidden className="size-4 shrink-0" />}
        <span className="min-w-0 flex-1 truncate">
          {label} · {meta}
        </span>
        <OutLink href={url} label={openLabel} />
      </div>
    </Card>
  )
}
