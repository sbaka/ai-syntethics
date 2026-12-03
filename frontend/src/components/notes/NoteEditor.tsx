import { BlockquotePlugin, BoldPlugin, H1Plugin, H2Plugin, H3Plugin, ItalicPlugin } from "@platejs/basic-nodes/react"
import { ListStyleType, someList, toggleList } from "@platejs/list"
import { MarkdownPlugin } from "@platejs/markdown"
import { BoldIcon, Heading2Icon, Heading3Icon, ItalicIcon, ListIcon, QuoteIcon } from "lucide-react"
import { KEYS } from "platejs"
import { ParagraphPlugin, Plate, useEditorRef, useEditorSelector, usePlateEditor, type PlateEditor } from "platejs/react"
import type { ReactNode } from "react"

import { ListKit } from "@/components/editor/plugins/list-kit"
import { BlockquoteElement } from "@/components/ui/blockquote-node"
import { Editor, EditorContainer } from "@/components/ui/editor"
import { FixedToolbar } from "@/components/ui/fixed-toolbar"
import { H1Element, H2Element, H3Element } from "@/components/ui/heading-node"
import { MarkToolbarButton } from "@/components/ui/mark-toolbar-button"
import { ParagraphElement } from "@/components/ui/paragraph-node"
import { ToolbarButton, ToolbarGroup } from "@/components/ui/toolbar"

/**
 * The note's editor: paragraphs, headings, bold and italic, bullet lists and blockquotes, nothing
 * more. Pasted Markdown is parsed (the MarkdownPlugin's default paste handling).
 */
const NOTE_PLUGINS = [
  ParagraphPlugin.withComponent(ParagraphElement),
  H1Plugin.withComponent(H1Element),
  H2Plugin.configure({ node: { component: H2Element }, rules: { break: { empty: "reset" } } }),
  H3Plugin.configure({ node: { component: H3Element }, rules: { break: { empty: "reset" } } }),
  BlockquotePlugin.configure({ node: { component: BlockquoteElement } }),
  BoldPlugin,
  ItalicPlugin,
  ...ListKit,
  // Write lists and emphasis the way noteToMarkdown does, so an edit changes only what was edited.
  MarkdownPlugin.configure({ options: { remarkStringifyOptions: { bullet: "-", emphasis: "_" } } }),
]

/**
 * Serialise the editor's content back to Markdown. The serialiser escapes every "[" in case it
 * opens a link; a line marker such as "[L13-15]" can't be one, so it is written back unescaped.
 */
function serializeNote(editor: PlateEditor): string {
  return editor
    .getApi(MarkdownPlugin)
    .markdown.serialize()
    .replace(/\\\[(L\d[\d,\s-]*)\]/g, "[$1]")
}

/**
 * Plate, seeded from Markdown. Every content change is serialised back through `onMarkdownChange`,
 * so the edit survives leaving edit mode, a tab switch or a layout remount. Remount it (change its
 * `key`) to start again from a different `markdown`.
 */
export function NoteEditor({
  markdown,
  onMarkdownChange,
  label,
  header,
  readOnly = false,
}: {
  markdown: string
  onMarkdownChange: (markdown: string) => void
  /** Accessible name of the editing surface. */
  label: string
  /** Rendered between the toolbar and the text, e.g. a hint. */
  header?: ReactNode
  /** While a new draft is on its way: nothing typed now would survive it. */
  readOnly?: boolean
}) {
  const editor = usePlateEditor({
    plugins: NOTE_PLUGINS,
    value: (e) => e.getApi(MarkdownPlugin).markdown.deserialize(markdown),
  })

  return (
    <Plate editor={editor} onValueChange={({ editor: e }) => onMarkdownChange(serializeNote(e))}>
      <div className="flex flex-col overflow-hidden rounded-lg border bg-card focus-within:border-ring">
        <FixedToolbar className="gap-0.5 px-2 py-1" aria-label="Formatting">
          <ToolbarGroup>
            <MarkToolbarButton nodeType={KEYS.bold} tooltip="Bold (Ctrl+B)" aria-label="Bold">
              <BoldIcon />
            </MarkToolbarButton>
            <MarkToolbarButton nodeType={KEYS.italic} tooltip="Italic (Ctrl+I)" aria-label="Italic">
              <ItalicIcon />
            </MarkToolbarButton>
          </ToolbarGroup>
          <ToolbarGroup>
            <BlockButton type={KEYS.h2} label="Section heading" icon={<Heading2Icon />} />
            <BlockButton type={KEYS.h3} label="Subheading" icon={<Heading3Icon />} />
            <BlockButton type={KEYS.blockquote} label="Quote" icon={<QuoteIcon />} />
            <BulletListButton />
          </ToolbarGroup>
        </FixedToolbar>
        {header}
        <EditorContainer variant={null}>
          <Editor
            variant="none"
            aria-label={label}
            readOnly={readOnly}
            autoFocus
            className="note-editor min-h-96 px-6 pt-4 pb-10 text-reading text-foreground"
          />
        </EditorContainer>
      </div>
    </Plate>
  )
}

function BlockButton({ type, label, icon }: { type: string; label: string; icon: ReactNode }) {
  const editor = useEditorRef()
  const pressed = useEditorSelector(
    (e) => e.api.some({ match: { type } }),
    [type],
  )
  return (
    <ToolbarButton
      tooltip={label}
      aria-label={label}
      pressed={pressed}
      onClick={() => {
        editor.tf.toggleBlock(type)
        editor.tf.focus()
      }}
      onMouseDown={(event) => event.preventDefault()}
    >
      {icon}
    </ToolbarButton>
  )
}

function BulletListButton() {
  const editor = useEditorRef()
  const pressed = useEditorSelector((e) => someList(e, ListStyleType.Disc), [])
  return (
    <ToolbarButton
      tooltip="Bulleted list"
      aria-label="Bulleted list"
      pressed={pressed}
      onClick={() => {
        toggleList(editor, { listStyleType: ListStyleType.Disc })
        editor.tf.focus()
      }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <ListIcon />
    </ToolbarButton>
  )
}
