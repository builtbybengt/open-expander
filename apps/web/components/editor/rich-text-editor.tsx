"use client"

import "./editor.css"

import { useEffect, useRef } from "react"

import { useMutation } from "convex/react"
import { toast } from "sonner"

import { errorMessage } from "@/lib/format"
import { uploadFile } from "@/lib/upload"
import { EditorContent, useEditor, type Editor } from "@tiptap/react"
import { Image } from "@tiptap/extension-image"
import { TableKit } from "@tiptap/extension-table"
import { TextAlign } from "@tiptap/extension-text-align"
import { TextStyleKit } from "@tiptap/extension-text-style"
import { Placeholder } from "@tiptap/extensions"
import { StarterKit } from "@tiptap/starter-kit"
import { api } from "@workspace/backend/convex/_generated/api"
import { cn } from "@workspace/ui/lib/utils"

import { TemplateTagHighlight } from "./template-tags"
import { EditorToolbar } from "./toolbar"

interface RichTextEditorProps {
  value: string
  onChange: (html: string) => void
  editable?: boolean
  className?: string
  onReady?: (editor: Editor) => void
}

export function useImageUpload() {
  const generateUploadUrl = useMutation(api.files.generateUploadUrl)
  const confirmUpload = useMutation(api.files.confirmUpload)
  return async (file: File) => {
    const uploadUrl = await generateUploadUrl()
    const storageId = await uploadFile(uploadUrl, file)
    const { url } = await confirmUpload({ storageId, kind: "image" })
    return url
  }
}

export function RichTextEditor({ value, onChange, editable = true, className, onReady }: RichTextEditorProps) {
  const uploadImage = useImageUpload()
  const uploadRef = useRef(uploadImage)
  uploadRef.current = uploadImage
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const insertImages = async (editor: Editor, files: File[], position?: number) => {
    for (const file of files) {
      const toastId = toast.loading(`Uploading ${file.name}…`)
      try {
        const url = await uploadRef.current(file)
        const chain = editor.chain().focus()
        if (position !== undefined) chain.setTextSelection(position)
        chain.setImage({ src: url, alt: file.name }).run()
        toast.dismiss(toastId)
      } catch (error) {
        toast.error(errorMessage(error), { id: toastId })
      }
    }
  }

  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      TextStyleKit,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: true } }),
      Image.configure({ inline: true, allowBase64: false }),
      Placeholder.configure({ placeholder: "Write your template… Use “Insert” to add variables and form fields." }),
      TemplateTagHighlight,
    ],
    content: value,
    editorProps: {
      attributes: { class: "oe-editor-content", "aria-label": "Template text" },
      handlePaste(view, event) {
        const files = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith("image/"))
        if (!files.length || !editorRef.current) return false
        event.preventDefault()
        void insertImages(editorRef.current, files)
        return true
      },
      handleDrop(view, event) {
        const files = [...(event.dataTransfer?.files ?? [])].filter((file) => file.type.startsWith("image/"))
        if (!files.length || !editorRef.current) return false
        event.preventDefault()
        const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        void insertImages(editorRef.current, files, position)
        return true
      },
    },
    onUpdate({ editor }) {
      onChangeRef.current(editor.isEmpty ? "" : editor.getHTML())
    },
  })

  const editorRef = useRef<Editor | null>(null)
  editorRef.current = editor

  useEffect(() => {
    if (editor) onReady?.(editor)
  }, [editor, onReady])

  useEffect(() => {
    editor?.setEditable(editable)
  }, [editor, editable])

  return (
    <div className={cn("oe-editor flex flex-col overflow-hidden rounded-lg border bg-background", className)}>
      {editable ? (
        <EditorToolbar editor={editor} onImages={(files) => editor && insertImages(editor, files)} />
      ) : null}
      <EditorContent editor={editor} className="flex-1 overflow-y-auto" />
    </div>
  )
}
