"use client"

import { useRef, useState } from "react"

import { useEditorState, type Editor } from "@tiptap/react"
import { EmojiPicker } from "frimousse"

import {
  Image01Icon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  PaintBoardIcon,
  Redo02Icon,
  SmileIcon,
  Table01Icon,
  TextAlignCenterIcon,
  TextAlignLeftIcon,
  TextAlignRightIcon,
  TextBoldIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  TextUnderlineIcon,
  Undo02Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { Input } from "@workspace/ui/components/input"
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip"
import { cn } from "@workspace/ui/lib/utils"

import { InsertMenu } from "./insert-menu"

const FONTS = [
  { value: "default", label: "Default" },
  { value: "Arial, Helvetica, sans-serif", label: "Arial" },
  { value: "Georgia, serif", label: "Georgia" },
  { value: "'Times New Roman', Times, serif", label: "Times New Roman" },
  { value: "Verdana, Geneva, sans-serif", label: "Verdana" },
  { value: "Tahoma, Geneva, sans-serif", label: "Tahoma" },
  { value: "'Trebuchet MS', sans-serif", label: "Trebuchet MS" },
  { value: "'Courier New', Courier, monospace", label: "Courier New" },
]

/**
 * Text colors end up inside e-mails, so they are content values (hex), not
 * UI tokens.
 */
const TEXT_COLORS = [
  "#000000", "#434343", "#666666", "#999999",
  "#D93025", "#E37400", "#F9AB00", "#188038",
  "#1A73E8", "#1468FF", "#9334E6", "#D01884",
]

function ToolButton({
  label,
  icon,
  active,
  disabled,
  onClick,
}: {
  label: string
  icon: typeof TextBoldIcon
  active?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-pressed={active}
            disabled={disabled}
            onClick={onClick}
            className={cn(active && "bg-muted text-foreground")}
          />
        }
      >
        <HugeiconsIcon icon={icon} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function EditorToolbar({
  editor,
  onImages,
}: {
  editor: Editor | null
  onImages: (files: File[]) => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState("")
  const [emojiOpen, setEmojiOpen] = useState(false)

  const state = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor
        ? {
            bold: editor.isActive("bold"),
            italic: editor.isActive("italic"),
            underline: editor.isActive("underline"),
            strike: editor.isActive("strike"),
            bullet: editor.isActive("bulletList"),
            ordered: editor.isActive("orderedList"),
            link: editor.isActive("link"),
            table: editor.isActive("table"),
            alignCenter: editor.isActive({ textAlign: "center" }),
            alignRight: editor.isActive({ textAlign: "right" }),
            font: (editor.getAttributes("textStyle").fontFamily as string | undefined) ?? "default",
            color: editor.getAttributes("textStyle").color as string | undefined,
            canUndo: editor.can().undo(),
            canRedo: editor.can().redo(),
          }
        : null,
  })

  if (!editor || !state) {
    return <div className="h-10 border-b bg-muted/30" />
  }

  const chain = () => editor.chain().focus()

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex flex-wrap items-center gap-0.5 border-b bg-muted/30 px-1.5 py-1"
    >
      <ToolButton label="Undo" icon={Undo02Icon} disabled={!state.canUndo} onClick={() => chain().undo().run()} />
      <ToolButton label="Redo" icon={Redo02Icon} disabled={!state.canRedo} onClick={() => chain().redo().run()} />
      <Separator orientation="vertical" className="mx-1 h-5" />

      <Select
        value={state.font}
        onValueChange={(value) =>
          value === "default" || !value
            ? chain().unsetFontFamily().run()
            : chain().setFontFamily(String(value)).run()
        }
        items={FONTS}
      >
        <SelectTrigger size="sm" className="w-36 border-transparent bg-transparent" aria-label="Font">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FONTS.map((font) => (
            <SelectItem key={font.value} value={font.value}>
              <span style={font.value === "default" ? undefined : { fontFamily: font.value }}>{font.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Separator orientation="vertical" className="mx-1 h-5" />

      <ToolButton label="Bold" icon={TextBoldIcon} active={state.bold} onClick={() => chain().toggleBold().run()} />
      <ToolButton label="Italic" icon={TextItalicIcon} active={state.italic} onClick={() => chain().toggleItalic().run()} />
      <ToolButton
        label="Underline"
        icon={TextUnderlineIcon}
        active={state.underline}
        onClick={() => chain().toggleUnderline().run()}
      />
      <ToolButton
        label="Strikethrough"
        icon={TextStrikethroughIcon}
        active={state.strike}
        onClick={() => chain().toggleStrike().run()}
      />

      <Popover>
        <Tooltip>
          <TooltipTrigger
            render={
              <PopoverTrigger
                render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Text color" />}
              />
            }
          >
            <HugeiconsIcon icon={PaintBoardIcon} />
          </TooltipTrigger>
          <TooltipContent>Text color</TooltipContent>
        </Tooltip>
        <PopoverContent className="w-auto">
          <div className="grid grid-cols-4 gap-1.5">
            {TEXT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Color ${color}`}
                onClick={() => chain().setColor(color).run()}
                className={cn(
                  "size-6 rounded-md ring-1 ring-foreground/10 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  state.color === color && "ring-2 ring-ring"
                )}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={() => chain().unsetColor().run()}>
            Standardfarbe
          </Button>
        </PopoverContent>
      </Popover>
      <Separator orientation="vertical" className="mx-1 h-5" />

      <ToolButton
        label="Align left"
        icon={TextAlignLeftIcon}
        active={!state.alignCenter && !state.alignRight}
        onClick={() => chain().setTextAlign("left").run()}
      />
      <ToolButton
        label="Center"
        icon={TextAlignCenterIcon}
        active={state.alignCenter}
        onClick={() => chain().setTextAlign("center").run()}
      />
      <ToolButton
        label="Align right"
        icon={TextAlignRightIcon}
        active={state.alignRight}
        onClick={() => chain().setTextAlign("right").run()}
      />
      <ToolButton
        label="Bulleted list"
        icon={LeftToRightListBulletIcon}
        active={state.bullet}
        onClick={() => chain().toggleBulletList().run()}
      />
      <ToolButton
        label="Numbered list"
        icon={LeftToRightListNumberIcon}
        active={state.ordered}
        onClick={() => chain().toggleOrderedList().run()}
      />
      <Separator orientation="vertical" className="mx-1 h-5" />

      <Popover
        open={linkOpen}
        onOpenChange={(open) => {
          setLinkOpen(open)
          if (open) setLinkUrl((editor.getAttributes("link").href as string | undefined) ?? "")
        }}
      >
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Link"
              className={cn(state.link && "bg-muted text-foreground")}
            />
          }
        >
          <HugeiconsIcon icon={Link01Icon} />
        </PopoverTrigger>
        <PopoverContent>
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (linkUrl.trim()) {
                chain().extendMarkRange("link").setLink({ href: linkUrl.trim() }).run()
              } else {
                chain().extendMarkRange("link").unsetLink().run()
              }
              setLinkOpen(false)
            }}
          >
            <Input
              autoFocus
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
              placeholder="https://…"
              aria-label="Link URL"
            />
            <div className="flex justify-end gap-2">
              {state.link ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    chain().extendMarkRange("link").unsetLink().run()
                    setLinkOpen(false)
                  }}
                >
                  Remove
                </Button>
              ) : null}
              <Button type="submit" size="sm">
                Apply
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Table"
              className={cn(state.table && "bg-muted text-foreground")}
            />
          }
        >
          <HugeiconsIcon icon={Table01Icon} />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-52">
          <DropdownMenuItem onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
            Insert table (3 × 3)
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!state.table} onClick={() => chain().addRowAfter().run()}>
            Add row below
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!state.table} onClick={() => chain().addColumnAfter().run()}>
            Add column right
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!state.table} onClick={() => chain().deleteRow().run()}>
            Delete row
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!state.table} onClick={() => chain().deleteColumn().run()}>
            Delete column
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!state.table} onClick={() => chain().toggleHeaderRow().run()}>
            Toggle header row
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={!state.table}
            onClick={() => chain().deleteTable().run()}
          >
            Delete table
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ToolButton label="Upload image" icon={Image01Icon} onClick={() => fileRef.current?.click()} />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ""
          if (files.length) onImages(files)
        }}
      />

      <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
        <PopoverTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Emoji" />}>
          <HugeiconsIcon icon={SmileIcon} />
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0">
          <EmojiPicker.Root
            locale="de"
            className="isolate flex h-80 w-72 flex-col"
            onEmojiSelect={({ emoji }) => {
              chain().insertContent(emoji).run()
              setEmojiOpen(false)
            }}
          >
            <EmojiPicker.Search
              placeholder="Search emoji…"
              className="z-10 mx-2 mt-2 h-8 rounded-md border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <EmojiPicker.Viewport className="relative flex-1 outline-none">
              <EmojiPicker.Loading className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                Loading…
              </EmojiPicker.Loading>
              <EmojiPicker.Empty className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                No emoji found
              </EmojiPicker.Empty>
              <EmojiPicker.List
                className="pb-1.5 select-none"
                components={{
                  CategoryHeader: ({ category, ...props }) => (
                    <div className="bg-popover px-3 pt-3 pb-1.5 text-xs font-medium text-muted-foreground" {...props}>
                      {category.label}
                    </div>
                  ),
                  Row: ({ children, ...props }) => (
                    <div className="scroll-my-1.5 px-1.5" {...props}>
                      {children}
                    </div>
                  ),
                  Emoji: ({ emoji, ...props }) => (
                    <button
                      className="flex size-8 items-center justify-center rounded-md text-lg data-active:bg-accent"
                      {...props}
                    >
                      {emoji.emoji}
                    </button>
                  ),
                }}
              />
            </EmojiPicker.Viewport>
          </EmojiPicker.Root>
        </PopoverContent>
      </Popover>

      <div className="ml-auto">
        <InsertMenu onInsert={(snippet) => chain().insertContent({ type: "text", text: snippet }).run()} />
      </div>
    </div>
  )
}
