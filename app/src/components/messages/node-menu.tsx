import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import {
  AddIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  BesideIcon,
  ButtonsIcon,
  CopyIcon,
  DeleteIcon,
  EditIcon,
  FrameIcon,
  ImageIcon,
  RedoIcon,
  UndoIcon,
} from "@/components/kit/icons"
import { BLOCK_ICONS } from "@/components/messages/labels"
import { useEditorContext } from "@/components/messages/use-editor"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { allowedBlocks, blocksIn, LIMITS, type BlockType } from "@/lib/custom-messages"

/** Clic droit dans le message : ce qu'on peut faire de l'élément visé, ou du message entier. */
export function NodeMenu({ nodeKey, children }: { nodeKey: string | null; children: ReactNode }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const place = nodeKey ? editor.index.places.get(nodeKey) : undefined
  const count = place?.list?.length ?? 0
  const inline = place?.kind === "button" || place?.kind === "image"
  const node = place?.node
  const parent = place && editor.index.places.get(place.parent)?.node
  const section = parent && "type" in parent && parent.type === "section" ? parent : null
  const isText = !!node && "content" in node
  // Dans un bouton, un clic droit ajoute après la rangée, pas dedans.
  let block = place
  while (block && block.kind !== "block") block = editor.index.places.get(block.parent)

  const add = (label: string, list: string, at: number) =>
    (blocksIn(editor.index, list)?.length ?? LIMITS.blocks) < LIMITS.blocks && (
      <ContextMenuSub>
        <ContextMenuSubTrigger>
          <AddIcon />
          {label}
        </ContextMenuSubTrigger>
        <ContextMenuSubContent>
          {allowedBlocks(editor.index, list).map((type: BlockType) => {
            const Icon = BLOCK_ICONS[type]
            return (
              <ContextMenuItem key={type} onSelect={() => editor.insert(list, at, type)}>
                <Icon />
                {t(`messages.blocks.${type}`)}
              </ContextMenuItem>
            )
          })}
        </ContextMenuSubContent>
      </ContextMenuSub>
    )

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      {/* Le nouvel élément garde le curseur. */}
      <ContextMenuContent className="w-60" onCloseAutoFocus={(e) => e.preventDefault()}>
        {nodeKey && (
          <ContextMenuItem onSelect={() => editor.select(nodeKey)}>
            <EditIcon />
            {t("messages.edit")}
          </ContextMenuItem>
        )}
        {place && nodeKey && (
          <>
            {place.list && (
              <ContextMenuItem disabled={!editor.canDuplicate(nodeKey)} onSelect={() => editor.duplicate(nodeKey)}>
                <CopyIcon />
                {t("messages.duplicate")}
              </ContextMenuItem>
            )}
            {isText && (
              <ContextMenuSub>
                <ContextMenuSubTrigger>
                  <BesideIcon />
                  {t("messages.beside.title")}
                </ContextMenuSubTrigger>
                <ContextMenuSubContent>
                  {(["image", "button"] as const).map((kind) => (
                    <ContextMenuItem key={kind} disabled={section?.accessory === kind} onSelect={() => editor.setBeside(nodeKey, kind)}>
                      {kind === "image" ? <ImageIcon /> : <ButtonsIcon />}
                      {t(`messages.${kind}.title`)}
                    </ContextMenuItem>
                  ))}
                  {section && <ContextMenuItem onSelect={() => editor.setBeside(nodeKey, null)}>{t("messages.beside.none")}</ContextMenuItem>}
                </ContextMenuSubContent>
              </ContextMenuSub>
            )}
            {node && "blocks" in node && "type" in node && (
              <ContextMenuItem onSelect={() => editor.unframe(nodeKey)}>
                <FrameIcon />
                {t("messages.container.unframe")}
              </ContextMenuItem>
            )}
            {count > 1 && (
              <>
                <ContextMenuSeparator />
                <ContextMenuItem disabled={place.index === 0} onSelect={() => editor.shift(nodeKey, -1)}>
                  {inline ? <ArrowLeftIcon /> : <ArrowUpIcon />}
                  {t(inline ? "messages.moveLeft" : "messages.moveUp")}
                </ContextMenuItem>
                <ContextMenuItem disabled={place.index === count - 1} onSelect={() => editor.shift(nodeKey, 1)}>
                  {inline ? <ArrowRightIcon /> : <ArrowDownIcon />}
                  {t(inline ? "messages.moveRight" : "messages.moveDown")}
                </ContextMenuItem>
              </>
            )}
            {block && (
              <>
                <ContextMenuSeparator />
                {add(t("messages.addBefore"), block.parent, block.index)}
                {add(t("messages.addAfter"), block.parent, block.index + 1)}
              </>
            )}
            <ContextMenuSeparator />
            <ContextMenuItem
              variant="destructive"
              onSelect={() => {
                if (place.list) editor.remove(nodeKey)
                // Ce qui est à droite d'un texte s'enlève sans toucher au texte.
                else if (section) editor.setBeside(section.texts[0].key, null)
              }}
            >
              <DeleteIcon />
              {t("messages.remove")}
            </ContextMenuItem>
          </>
        )}
        {!nodeKey && (
          <>
            {add(t("messages.add"), editor.doc.key, editor.doc.blocks.length)}
            <ContextMenuSeparator />
            <ContextMenuItem disabled={!editor.undo} onSelect={() => editor.undo?.()}>
              <UndoIcon />
              {t("messages.undo")}
            </ContextMenuItem>
            <ContextMenuItem disabled={!editor.redo} onSelect={() => editor.redo?.()}>
              <RedoIcon />
              {t("messages.redo")}
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}
