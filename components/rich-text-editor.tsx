"use client"


import { toast } from "sonner";
import { ArrowUpDown, Bold, Italic, Link, RotateCcw, Subscript, Superscript, Underline } from "lucide-react"
import type React from "react"
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { BuilderToolbarContext } from "./builder-toolbar-context"
import { createPortal } from "react-dom"
import { applyTextParagraphSpacing, PARAGRAPH_SPACING_ATTRIBUTE, parseParagraphSpacing, removeTextParagraphSpacing, setTrackedParagraphStyle } from "@/lib/text-paragraph-spacing"

import { isEmailLinkUrl } from "@/lib/email-links"
import { TEXT_FONT_FAMILIES } from "@/lib/email-fonts"

const paragraphSelector = "blockquote,div,h1,h2,h3,h4,h5,h6,li,p,pre"
const paragraphBoundarySelector = `${paragraphSelector},article,aside,dl,figure,footer,header,hr,ol,section,table,ul`
const paragraphClipboardType = "application/x-catalyst-paragraphs"

function normalizeLooseParagraphs(editor: HTMLElement, range: Range) {
  const { startContainer, startOffset, endContainer, endOffset } = range
  const children = Array.from(editor.childNodes)
  const markers = new Map<number, Comment>()
  for (const [node, offset] of [[startContainer, startOffset], [endContainer, endOffset]] as const) {
    if (node === editor && !markers.has(offset)) {
      const marker = document.createComment("")
      editor.insertBefore(marker, children[offset] ?? null)
      markers.set(offset, marker)
    }
  }
  let paragraph: HTMLElement | null = null
  for (const node of Array.from(editor.childNodes)) {
    if (node instanceof HTMLElement && node.matches(paragraphBoundarySelector)) {
      paragraph = null
    } else if (paragraph || (node.nodeType !== Node.COMMENT_NODE &&
      (node.nodeType !== Node.TEXT_NODE || node.textContent?.trim()))) {
      if (!paragraph) {
        paragraph = document.createElement("div")
        node.before(paragraph)
      }
      paragraph.appendChild(node)
    }
  }
  const startMarker = startContainer === editor ? markers.get(startOffset) : undefined
  const endMarker = endContainer === editor ? markers.get(endOffset) : undefined
  if (startMarker) range.setStartBefore(startMarker)
  else range.setStart(startContainer, startOffset)
  if (endMarker) range.setEndBefore(endMarker)
  else range.setEnd(endContainer, endOffset)
  for (const marker of markers.values()) marker.remove()
}

const scriptBaseSizeAttribute = "data-script-base-size"
const scriptScale = 0.75

function findScript(node: Node, tag: "sup" | "sub"): HTMLElement | null {
  const element = node instanceof HTMLElement ? node : node.parentElement
  return element?.closest<HTMLElement>(tag) ?? null
}

function removeScriptFromRange(script: HTMLElement, range: Range): Range {
  const before = range.cloneRange()
  before.setStart(script, 0)
  before.setEnd(range.startContainer, range.startOffset)

  const after = range.cloneRange()
  after.setStart(range.endContainer, range.endOffset)
  after.setEnd(script, script.childNodes.length)

  const selected = range.cloneContents()
  for (const span of Array.from(selected.querySelectorAll<HTMLElement>(`[${scriptBaseSizeAttribute}]`))) {
    span.style.fontSize = span.getAttribute(scriptBaseSizeAttribute) || ""
    span.removeAttribute(scriptBaseSizeAttribute)
  }
  // A selection inside one styled run is cloned as bare text. Preserve its
  // inline styles explicitly when the enclosing script is removed.
  let content: DocumentFragment | HTMLElement = selected
  for (let element = range.commonAncestorContainer instanceof HTMLElement
      ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
      element && element !== script; element = element.parentElement) {
    const wrapper = element.cloneNode(false) as HTMLElement
    wrapper.removeAttribute("id")
    const baseSize = wrapper.getAttribute(scriptBaseSizeAttribute)
    if (baseSize) {
      wrapper.style.fontSize = baseSize
      wrapper.removeAttribute(scriptBaseSizeAttribute)
    }
    wrapper.append(content)
    content = wrapper
  }

  const first = content instanceof HTMLElement ? content : content.firstChild!
  const last = content instanceof HTMLElement ? content : content.lastChild!
  const replacement = document.createDocumentFragment()
  for (const [part, insertSelection] of [[before, false], [after, true]] as const) {
    if (insertSelection) replacement.append(content)
    const fragment = part.cloneContents()
    if (!fragment.textContent && !fragment.querySelector("img,br")) continue
    const wrapper = script.cloneNode(false) as HTMLElement
    if (insertSelection) wrapper.removeAttribute("id")
    wrapper.append(fragment)
    replacement.append(wrapper)
  }
  script.replaceWith(replacement)

  const result = document.createRange()
  result.setStartBefore(first)
  result.setEndAfter(last)
  return result
}

const fontSizes = ["10px", "12px", "14px", "16px", "18px", "20px", "24px", "28px", "32px", "40px", "48px"]
const lineHeights = fontSizes.slice(2, 9)
const typographyControl = "h-8 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 hover:border-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"

function PixelInput({ label, placeholder, value, options, onCommit }: {
  label: string
  placeholder: string
  value: string
  options: string[]
  onCommit: (value: string) => void
}) {
  const listId = useId()
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <>
      <input type="number" min="1" max="300" step="any" list={listId}
        aria-label={label} title={`${label} in pixels`} placeholder={placeholder}
        className={typographyControl} value={draft ?? (value.endsWith("px") ? value.slice(0, -2) : "")}
        onChange={e => setDraft(e.currentTarget.value)}
        onBlur={e => {
          if (draft === null) return
          setDraft(null)
          const pixels = e.currentTarget.valueAsNumber
          if (pixels >= 1 && pixels <= 300) onCommit(`${pixels}px`)
        }}
        onKeyDown={e => {
          if (e.key === "Enter") {
            e.preventDefault()
            e.currentTarget.blur()
          }
        }}
      />
      <datalist id={listId}>
        {options.map(option => <option key={option} value={option.slice(0, -2)} />)}
      </datalist>
    </>
  )
}

function selectedTextNodes(range: Range): Text[] {
  const root = range.commonAncestorContainer
  if (root.nodeType === Node.TEXT_NODE) return [root as Text]
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent && range.intersectsNode(node)) nodes.push(node as Text)
  }
  return nodes
}

const fontLabel = (font: string) => font.split(",")[0].trim().replace(/^["']|["']$/g, "")

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect

interface SelectionBoundary {
  path: number[]
  offset: number
}

interface SelectionSnapshot {
  start: SelectionBoundary
  end: SelectionBoundary
}

function getNodePath(root: Node, node: Node): number[] | null {
  const path: number[] = [];
  let current: Node | null = node;

  while (current && current !== root) {
    const parent: Node | null = current.parentNode;
    if (!parent) return null;
    const index = Array.prototype.indexOf.call(parent.childNodes, current);
    if (index < 0) return null;
    path.unshift(index);
    current = parent;
  }

  return current === root ? path : null;
}

function getSelectionSnapshot(root: HTMLElement, range?: Range | null): SelectionSnapshot | null {
  if (!range) return null;
  const startPath = getNodePath(root, range.startContainer);
  const endPath = getNodePath(root, range.endContainer);
  if (!startPath || !endPath) return null;
  return {
    start: { path: startPath, offset: range.startOffset },
    end: { path: endPath, offset: range.endOffset },
  }
}

function resolveBoundary(root: Node, boundary: SelectionBoundary): { node: Node; offset: number } | null {
  let node = root;
  for (const index of boundary.path) {
    const child = node.childNodes[index];
    if (!child) return null;
    node = child;
  }
  const maxOffset = node.nodeType === Node.TEXT_NODE ? node.textContent?.length ?? 0 : node.childNodes.length;
  return { node, offset: Math.min(boundary.offset, maxOffset) };
}

function rangeFromSnapshot(root: HTMLElement, snapshot: SelectionSnapshot | null): Range | null {
  if (!snapshot) return null;
  const start = resolveBoundary(root, snapshot.start);
  const end = resolveBoundary(root, snapshot.end);
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}

interface RichTextEditorProps {

  value: string
  onChange: (value: string) => void
  style?: React.CSSProperties
  className?: string
  isSelected?: boolean
  paragraphSpacingPx?: number
  useBlockColorPresets?: boolean
  selectionPresets?: readonly { name: string; hex: string }[]
  selectionColorComponentId?: string
  allowIsiBulletColorOverride?: boolean
  preserveSelectionColor?: boolean
  inline?: boolean
  toolbarPlacement?: "below" | "selection"
}

export function RichTextEditor({ value, onChange, style, className, isSelected, paragraphSpacingPx, useBlockColorPresets, selectionPresets, selectionColorComponentId, allowIsiBulletColorOverride, preserveSelectionColor, inline = false, toolbarPlacement = "below" }: RichTextEditorProps) {
  const { formatting: formattingHost, sidebarFormatting, applySelectionColor, setSelectionColor } = useContext(BuilderToolbarContext)
  const inTextSection = formattingHost?.dataset.formattingPlacement === "text-section"
  const keepFormattingVisible = sidebarFormatting && inTextSection && useBlockColorPresets
  const floating = !formattingHost && toolbarPlacement === "selection"
  const editorRef = useRef<HTMLDivElement>(null)
  const selectionColorInputRef = useRef<HTMLInputElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const changeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const undoHistoryRef = useRef<string[]>([])
  const redoHistoryRef = useRef<string[]>([])
  const lastEditorHtmlRef = useRef<string | null>(null)
  const editorId = useId()
  const [hasTextSelection, setHasTextSelection] = useState(false)
  const [selectionHexDraft, setSelectionHexDraft] = useState<string | null>(null)
  const [selectionHexError, setSelectionHexError] = useState(false)
  const [boldActive, setBoldActive] = useState(false)
  const [selectionColors, setSelectionColors] = useState<string[]>([])
  const [selectionFont, setSelectionFont] = useState("")
  const [selectionSize, setSelectionSize] = useState("")
  const [selectionLineHeight, setSelectionLineHeight] = useState("")
  const [focused, setFocused] = useState(false)
  const [paragraphPadding, setParagraphPadding] = useState("0")
  const [mixedParagraphSpacing, setMixedParagraphSpacing] = useState(false)
  const paragraphPaddingDirty = useRef(false)
  const [toolbarPosition, setToolbarPosition] = useState<{ top: number; left: number } | null>(null)
  const savedRangeRef = useRef<Range | null>(null)

  // Link dialog state
  const [linkDialog, setLinkDialog] = useState<{ open: boolean; url: string; title: string }>({
    open: false, url: "", title: ""
  })
  // Saved range when dialog opens (prompt steals focus)
  const pendingRangeRef = useRef<Range | null>(null)
  const pendingLinkRef = useRef<HTMLAnchorElement | null>(null)
  const [linkError, setLinkError] = useState(false)

  const getParagraphsForRange = (range: Range): HTMLElement[] => {
    const editor = editorRef.current
    if (!editor) return []

    const blocks = Array.from(editor.querySelectorAll<HTMLElement>(paragraphSelector))
      .filter(element => !element.querySelector(paragraphSelector))
      .filter(element => range.intersectsNode(element))
    if (paragraphSpacingPx === undefined) return blocks
    if (range.collapsed) {
      const anchor = range.startContainer
      return blocks.filter(block => block.contains(anchor)).slice(0, 1)
    }
    return blocks.filter(block => {
      const boundary = document.createRange()
      boundary.selectNodeContents(block)
      if (boundary.collapsed) return true
      boundary.collapse(true)
      if (range.compareBoundaryPoints(Range.END_TO_END, boundary) <= 0) return false
      boundary.selectNodeContents(block)
      boundary.collapse(false)
      return range.compareBoundaryPoints(Range.START_TO_START, boundary) < 0
    })
  }

  const updateToolbarPosition = () => {
    if (!floating) return
    const editor = editorRef.current
    const selection = window.getSelection()
    if (!editor) {
      setToolbarPosition(null)
      return
    }

    const selectionRange = selection && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null
    const range = selectionRange &&
      !selectionRange.collapsed &&
      editor.contains(selectionRange.startContainer) &&
      editor.contains(selectionRange.endContainer)
      ? selectionRange
      : savedRangeRef.current
    if (!range || range.collapsed) {
      setToolbarPosition(null)
      return
    }
    if (!editor.contains(range.startContainer) || !editor.contains(range.endContainer)) {
      setToolbarPosition(null)
      return
    }

    const selectionRect = range.getBoundingClientRect()
    if (selectionRect.width === 0 && selectionRect.height === 0) {
      setToolbarPosition(null)
      return
    }

    const toolbarWidth = toolbarRef.current?.offsetWidth || 256
    const toolbarHeight = toolbarRef.current?.offsetHeight || 190
    const maxLeft = Math.max(8, window.innerWidth - toolbarWidth - 8)
    const left = Math.max(
      8,
      Math.min(
        selectionRect.left + selectionRect.width / 2 - toolbarWidth / 2,
        maxLeft,
      ),
    )
    const preferredTop = selectionRect.top >= toolbarHeight + 8
      ? selectionRect.top - toolbarHeight - 8
      : selectionRect.bottom + 8
    const maxTop = Math.max(8, window.innerHeight - toolbarHeight - 8)
    const top = Math.max(8, Math.min(preferredTop, maxTop))
    setToolbarPosition((current) =>
      current?.top === top && current.left === left ? current : { top, left }
    )
  }

  const splitSelectedBreakLines = (range: Range): HTMLElement[] | null => {
    const editor = editorRef.current
    if (!editor) return null

    const blockSelector = "blockquote,div,h1,h2,h3,h4,h5,h6,li,p,pre"
    const blocks = Array.from(editor.querySelectorAll<HTMLElement>(blockSelector))
      .filter((element) => !element.querySelector(blockSelector) && range.intersectsNode(element))
    if (blocks.length === 0 && editor.querySelector("br")) blocks.push(editor)

    const startContainer = range.startContainer
    const startOffset = range.startOffset
    const endContainer = range.endContainer
    const endOffset = range.endOffset
    const selectedLines: HTMLElement[] = []
    let didSplit = false

    blocks.forEach((block) => {
      const childNodes = Array.from(block.childNodes)
      if (!childNodes.some((node) => node.nodeName === "BR")) return

      didSplit = true
      const lines: Node[][] = [[]]
      childNodes.forEach((node) => {
        if (node.nodeName === "BR") lines.push([])
        else lines[lines.length - 1].push(node)
      })
      const selectedLineFlags = lines.map((nodes) =>
        nodes.some((node) => range.intersectsNode(node))
      )

      const lineElements = lines.map((nodes, index) => {
        const line = block === editor
          ? document.createElement("div")
          : block.cloneNode(false) as HTMLElement
        if (line !== block) {
          line.removeAttribute("id")
          if (index > 0) setTrackedParagraphStyle(line, "paddingTop", "")
        }
        if (selectedLineFlags[index]) selectedLines.push(line)
        nodes.forEach((node) => line.appendChild(node))
        return line
      })

      if (block === editor) {
        editor.replaceChildren(...lineElements)
      } else {
        block.replaceWith(...lineElements)
      }
    })

    if (!didSplit) return null

    const updatedRange = document.createRange()
    if (editor.contains(startContainer) && editor.contains(endContainer)) {
      updatedRange.setStart(startContainer, startOffset)
      updatedRange.setEnd(endContainer, endOffset)
    } else if (selectedLines.length > 0) {
      updatedRange.selectNodeContents(selectedLines[0])
      updatedRange.setEnd(
        selectedLines[selectedLines.length - 1],
        selectedLines[selectedLines.length - 1].childNodes.length,
      )
    } else {
      return []
    }
    savedRangeRef.current = updatedRange
    return selectedLines
  }

  const readSelectionStyle = (range: Range) => {
    setHasTextSelection(!range.collapsed)
    const selectedNodes = selectedTextNodes(range)
    const bold = (node: Node) => {
      const element = node instanceof HTMLElement ? node : node.parentElement
      return !!element && Number.parseInt(window.getComputedStyle(element).fontWeight, 10) >= 600
    }
    setBoldActive(range.collapsed ? bold(range.startContainer) : selectedNodes.length > 0 && selectedNodes.every(bold))
    const colors = new Set<string>()
    const fonts = new Set<string>()
    const sizes = new Set<string>()
    const nodes = range.collapsed ? [range.startContainer] : selectedNodes
    for (const node of nodes) {
      const element = node instanceof HTMLElement ? node : node.parentElement
      if (!element) continue
      const { color, fontFamily, fontSize } = window.getComputedStyle(element)
      const channels = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
      if (channels) colors.add("#" + channels.slice(1).map(value => Number(value).toString(16).padStart(2, "0")).join(""))
      fonts.add(fontLabel(fontFamily))
      sizes.add(element.closest(`[${scriptBaseSizeAttribute}]`)?.getAttribute(scriptBaseSizeAttribute) ?? fontSize)
    }
    setSelectionColors([...colors])
    setSelectionFont(fonts.size === 1 ? [...fonts][0] : "")
    setSelectionSize(sizes.size === 1 ? [...sizes][0] : "")
  }

  const syncParagraphSpacing = (paragraphs: HTMLElement[]) => {
    if (paragraphPaddingDirty.current) return
    const values = paragraphSpacingPx === undefined
      ? [Number.parseFloat(paragraphs[0]?.style.paddingTop || "") || 0]
      : paragraphs.map(paragraph => parseParagraphSpacing(paragraph.getAttribute(PARAGRAPH_SPACING_ATTRIBUTE)) ?? paragraphSpacingPx)
    const mixed = new Set(values).size > 1
    setMixedParagraphSpacing(mixed)
    setParagraphPadding(mixed ? "" : String(values[0] ?? 0))
  }

  const saveSelection = () => {
    const selection = window.getSelection()
    const editor = editorRef.current
    if (selection && editor && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      if (editor.contains(range.startContainer) && editor.contains(range.endContainer)) {
        savedRangeRef.current = range.cloneRange()
        readSelectionStyle(range)
        const paragraphs = getParagraphsForRange(range)
        setSelectionLineHeight(window.getComputedStyle(paragraphs[0] ?? editor).lineHeight)
        syncParagraphSpacing(paragraphs)
      }
    }
    updateToolbarPosition()
  }

  const restoreSelection = () => {
    const selection = window.getSelection()
    if (selection && savedRangeRef.current) {
      selection.removeAllRanges()
      selection.addRange(savedRangeRef.current)
    }
  }

  useBrowserLayoutEffect(() => {
    if (isSelected || !useBlockColorPresets) return
    savedRangeRef.current = null
  }, [isSelected, useBlockColorPresets])

  useBrowserLayoutEffect(() => {
    if (editorRef.current) {
      const editor = editorRef.current;
      const spacedValue = paragraphSpacingPx === undefined
        ? value
        : applyTextParagraphSpacing(value, paragraphSpacingPx)
      const normalizedTarget = document.createElement("div");
      normalizedTarget.innerHTML = spacedValue;
      if (editor.innerHTML !== normalizedTarget.innerHTML) {
        const selection = window.getSelection();
        const liveRange = selection?.rangeCount ? selection.getRangeAt(0) : null;
        const liveSnapshot = getSelectionSnapshot(editor, liveRange);
        const savedSnapshot = getSelectionSnapshot(editor, savedRangeRef.current);
        editor.innerHTML = normalizedTarget.innerHTML;
        const restoredRange = rangeFromSnapshot(editor, liveSnapshot);
        savedRangeRef.current = rangeFromSnapshot(editor, savedSnapshot) ?? restoredRange?.cloneRange() ?? null;
        if (selection && restoredRange && document.activeElement === editor) {
          selection.removeAllRanges();
          selection.addRange(restoredRange);
        }
      }
      lastEditorHtmlRef.current = editor.innerHTML
    }
  }, [value, paragraphSpacingPx])

  useEffect(() => () => {
    if (changeTimerRef.current) clearTimeout(changeTimerRef.current)
  }, [])

  useLayoutEffect(() => {
    if (floating && toolbarPosition) updateToolbarPosition()
  }, [floating, toolbarPosition])

  useEffect(() => {
    if (!focused || !floating) return
    const repositionToolbar = () => updateToolbarPosition()
    window.addEventListener("scroll", repositionToolbar, true)
    window.addEventListener("resize", repositionToolbar)
    const handleSelectionChange = () => {
      const editor = editorRef.current
      const selection = window.getSelection()
      if (
        editor &&
        selection &&
        selection.rangeCount > 0 &&
        !selection.isCollapsed
      ) {
        const range = selection.getRangeAt(0)
        if (editor.contains(range.startContainer) && editor.contains(range.endContainer)) {
          savedRangeRef.current = range.cloneRange()
        }
      }
      updateToolbarPosition()
    }
    document.addEventListener("selectionchange", handleSelectionChange)
    return () => {
      window.removeEventListener("scroll", repositionToolbar, true)
      window.removeEventListener("resize", repositionToolbar)
      document.removeEventListener("selectionchange", handleSelectionChange)
    }
  }, [focused, floating])

  const flushInput = () => {
    if (changeTimerRef.current) {
      clearTimeout(changeTimerRef.current)
      changeTimerRef.current = null
    }
    if (editorRef.current) {
      const html = editorRef.current.innerHTML
      onChange(paragraphSpacingPx === undefined ? html : removeTextParagraphSpacing(html))
    }
  }

  const applyHistorySnapshot = (html: string) => {
    const editor = editorRef.current
    if (!editor) return

    const selection = window.getSelection()
    const snapshot = getSelectionSnapshot(editor, selection?.rangeCount ? selection.getRangeAt(0) : null)
    editor.innerHTML = html
    lastEditorHtmlRef.current = html
    const restoredRange = rangeFromSnapshot(editor, snapshot)
    const range = restoredRange ?? document.createRange()
    if (!restoredRange) {
      range.selectNodeContents(editor)
      range.collapse(false)
    }
    if (selection) {
      selection.removeAllRanges()
      selection.addRange(range)
      savedRangeRef.current = range.cloneRange()
      syncParagraphSpacing(getParagraphsForRange(range))
    }

    if (changeTimerRef.current) {
      clearTimeout(changeTimerRef.current)
      changeTimerRef.current = null
    }
    onChange(paragraphSpacingPx === undefined ? html : removeTextParagraphSpacing(html))
  }

  const undo = () => {
    const editor = editorRef.current
    const previousHtml = undoHistoryRef.current.pop()
    if (!editor || previousHtml === undefined) return

    redoHistoryRef.current.push(editor.innerHTML)
    applyHistorySnapshot(previousHtml)
  }

  const redo = () => {
    const editor = editorRef.current
    const nextHtml = redoHistoryRef.current.pop()
    if (!editor || nextHtml === undefined) return

    undoHistoryRef.current.push(editor.innerHTML)
    applyHistorySnapshot(nextHtml)
  }

  const handleInput = () => {
    const editor = editorRef.current
    if (editor) {
      const currentHtml = editor.innerHTML
      const previousHtml = lastEditorHtmlRef.current
      if (previousHtml !== null && previousHtml !== currentHtml) {
        undoHistoryRef.current.push(previousHtml)
        if (undoHistoryRef.current.length > 100) undoHistoryRef.current.shift()
        redoHistoryRef.current = []
      }
      lastEditorHtmlRef.current = currentHtml
    }

    updateToolbarPosition()
    if (changeTimerRef.current) clearTimeout(changeTimerRef.current)
    changeTimerRef.current = setTimeout(flushInput, 300)
  }

  const LinkifyText = () => {
    restoreSelection()
    const selection = window.getSelection()
    const editor = editorRef.current
    if (!selection?.rangeCount || !editor) return

    const range = selection.getRangeAt(0)
    if (!editor.contains(range.commonAncestorContainer)) return

    const start = range.startContainer
    const element = start instanceof Element ? start : start.parentElement
    const link = element?.closest("a")
    const existing = link && editor.contains(link) && link.contains(range.endContainer) ? link : null
    if (!existing && range.collapsed) {
      toast.info("Select text to link or place your cursor inside an existing link.", { id: "link-selection" })
      return
    }
    if (!existing && Array.from(editor.querySelectorAll("a")).some(anchor => range.intersectsNode(anchor))) {
      toast.info("Select text within one link to edit it.", { id: "link-selection" })
      return
    }

    pendingRangeRef.current = range.cloneRange()
    pendingLinkRef.current = existing
    setLinkError(false)
    setLinkDialog({ open: true, url: existing?.getAttribute("href") || "", title: existing?.title || "" })
  }

  const applyLink = (remove = false) => {
    const url = linkDialog.url.trim()
    if (!remove && !isEmailLinkUrl(url)) {
      setLinkError(true)
      return
    }

    const range = pendingRangeRef.current
    const editor = editorRef.current
    if (!range || !editor?.contains(range.commonAncestorContainer)) return
    const existing = pendingLinkRef.current

    if (remove && existing) {
      existing.replaceWith(...Array.from(existing.childNodes))
    } else {
      const anchor = existing ?? document.createElement("a")
      if (!existing) {
        anchor.target = "_blank"
        anchor.rel = "noopener noreferrer"
        anchor.style.color = "inherit"
        anchor.style.textDecoration = "underline"
        anchor.appendChild(range.extractContents())
        range.insertNode(anchor)
      }
      anchor.setAttribute("href", url)
      anchor.setAttribute("data-email-edited-link", "true")
      if (linkDialog.title.trim()) anchor.title = linkDialog.title.trim()
      else anchor.removeAttribute("title")
      range.selectNodeContents(anchor)
    }

    setLinkDialog({ open: false, url: "", title: "" })
    editor.focus()
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    saveSelection()
    handleInput()
    flushInput()
  }

  const toggleScript = (command: "superscript" | "subscript") => {
    restoreSelection()
    const selection = window.getSelection()
    const editor = editorRef.current
    if (!selection?.rangeCount || !editor) return
    const range = selection.getRangeAt(0)
    if (range.collapsed || !editor.contains(range.commonAncestorContainer)) return

    const tag = command === "superscript" ? "sup" : "sub"
    const script = findScript(range.startContainer, tag)
    if (script && script === findScript(range.endContainer, tag) && range.toString()) {
      const updated = removeScriptFromRange(script, range)
      selection.removeAllRanges()
      selection.addRange(updated)
    } else {
      document.execCommand(command)
    }
    saveSelection()
    handleInput()
    flushInput()
  }

  const applyInlineStyle = (
    selection: Selection,
    range: Range,
    property: "fontFamily" | "fontSize" | "color",
    value: string,
  ) => {
    // Format each text run so selections spanning links or paragraphs keep their markup.
    const runs = selectedTextNodes(range).map(node => ({
      node,
      start: node === range.startContainer ? range.startOffset : 0,
      end: node === range.endContainer ? range.endOffset : node.length,
    })).filter(({ start, end }) => end > start)
    if (runs.length === 0) return

    const formatted = runs.map(({ node, start, end }) => {
      const parent = node.parentElement
      const scaledScript = property === "fontSize" && parent?.closest("sup,sub")
      const applied = scaledScript ? `${Number.parseFloat(value) * scriptScale}px` : value
      const setStyle = (element: HTMLElement) => {
        element.style[property] = applied
        if (property === "color") {
          element.style.setProperty("-webkit-text-fill-color", value, "important")
          if (preserveSelectionColor || element.hasAttribute("data-email-selection-color")) {
            element.setAttribute("data-email-selection-color", value)
          }
        }
        if (scaledScript) element.setAttribute(scriptBaseSizeAttribute, value)
        else if (property === "fontSize") element.removeAttribute(scriptBaseSizeAttribute)
      }
      if (start === 0 && end === node.length && parent?.tagName === "SPAN" && parent.childNodes.length === 1) {
        setStyle(parent)
        return node
      }
      if (end < node.length) node.splitText(end)
      const selected = start > 0 ? node.splitText(start) : node
      const span = document.createElement("span")
      setStyle(span)
      selected.replaceWith(span)
      span.appendChild(selected)
      return selected
    })
    const last = formatted[formatted.length - 1]
    range.setStart(formatted[0], 0)
    range.setEnd(last, last.length)
    selection.removeAllRanges()
    selection.addRange(range)
    savedRangeRef.current = range.cloneRange()
    readSelectionStyle(range)
    handleInput()
    // Publish toolbar edits immediately so a blur save cannot replay older markup.
    flushInput()
  }

  const applyTypography = (property: "fontFamily" | "fontSize", value: string) => {
    restoreSelection()
    const selection = window.getSelection()
    const editor = editorRef.current
    if (!selection?.rangeCount || !editor) return
    const range = selection.getRangeAt(0)
    if (range.collapsed || !editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return
    applyInlineStyle(selection, range, property, value)
  }

  const applyColor = (color: string) => {
    const selection = window.getSelection()
    const editor = editorRef.current
    if (!selection || !editor) return

    const isEditorSelection = (range: Range) => !range.collapsed &&
      editor.contains(range.startContainer) && editor.contains(range.endContainer)
    const liveRange = selection.rangeCount > 0 ? selection.getRangeAt(0) : null
    if (!liveRange || !isEditorSelection(liveRange)) restoreSelection()
    if (selection.rangeCount === 0) return

    const range = selection.getRangeAt(0)
    if (!isEditorSelection(range)) return

    const commonAncestor = range.commonAncestorContainer
    let targetElement: HTMLElement | null = null

    if (commonAncestor.nodeType === Node.TEXT_NODE) {
      targetElement = commonAncestor.parentElement
    } else if (commonAncestor.nodeType === Node.ELEMENT_NODE) {
      targetElement = commonAncestor as HTMLElement
    }

    const markerCell = allowIsiBulletColorOverride && targetElement?.closest("td")
    if (markerCell && editor.contains(markerCell) &&
        markerCell.textContent?.trim() === "•" && range.toString().trim() === "•") {
      markerCell.setAttribute("data-orserdu-isi-bullet-color", color)
      for (const element of [markerCell, ...markerCell.querySelectorAll<HTMLElement>("span, font, b, strong, i, em, u")]) {
        element.style.setProperty("color", color, "important")
        element.style.setProperty("-webkit-text-fill-color", color, "important")
      }
      savedRangeRef.current = range.cloneRange()
      setSelectionColors([color])
      handleInput()
      flushInput()
      return
    }

    // The element that draws the underline owns its color.
    for (let element = targetElement; element && element !== editor; element = element.parentElement) {
      if (!element.contains(range.startContainer) || !element.contains(range.endContainer)) break
      const decoration = window.getComputedStyle(element).textDecorationLine
      if (decoration.includes("underline") && element.textContent === range.toString()) {
        element.style.textDecorationColor = color
      }
    }
    applyInlineStyle(selection, range, "color", color)
  }

  useBrowserLayoutEffect(() => {
    const input = selectionColorInputRef.current
    if (!input) return
    input.value = selectionColors[0] || "#000000"
    const applyChosenColor = () => applyColor(input.value)
    input.addEventListener("input", applyChosenColor)
    return () => input.removeEventListener("input", applyChosenColor)
  })

  useBrowserLayoutEffect(() => {
    const editor = editorRef.current
    const range = savedRangeRef.current
    if (!sidebarFormatting || !isSelected || !hasTextSelection || !focused || !editor || !range ||
        range.collapsed || !editor.contains(range.commonAncestorContainer) ||
        typeof Highlight === "undefined" || !CSS.highlights) return
    const highlight = new Highlight(range)
    CSS.highlights.set("builder-text-selection", highlight)
    return () => {
      if (CSS.highlights.get("builder-text-selection") === highlight) {
        CSS.highlights.delete("builder-text-selection")
      }
    }
  })

  useBrowserLayoutEffect(() => {
    if (!setSelectionColor || !selectionColorComponentId || !isSelected || !focused || !hasTextSelection) return
    setSelectionColor({ editorId, componentId: selectionColorComponentId, color: selectionColors.length === 1 ? selectionColors[0] : "" })
    return () => setSelectionColor(current => current?.editorId === editorId ? null : current)
  }, [setSelectionColor, selectionColorComponentId, editorId, isSelected, focused, hasTextSelection, selectionColors])

  useBrowserLayoutEffect(() => {
    if (!applySelectionColor || !useBlockColorPresets || !isSelected || !focused) return;

    const applyPreset = (color: string) => {
      const selection = window.getSelection();
      const editor = editorRef.current;
      if (!editor) return false;
      const isInside = (range: Range | null): range is Range =>
        !!range && editor.contains(range.startContainer) && editor.contains(range.endContainer);
      const live = selection?.rangeCount ? selection.getRangeAt(0) : null;
      const range = isInside(live) ? live : hasTextSelection ? savedRangeRef.current : null;
      if (!isInside(range) || range.collapsed) return false;

      savedRangeRef.current = range.cloneRange();
      applyColor(color);
      return true;
    };

    applySelectionColor.current = applyPreset;
    return () => {
      if (applySelectionColor.current === applyPreset) applySelectionColor.current = null;
    };
  });

  const applyFormattingCommand = (command: "bold" | "italic" | "underline") => {
    restoreSelection()
    document.execCommand(command)
    handleInput()
    saveSelection()
    flushInput()
  }

  const getSelectedParagraphs = (): HTMLElement[] => {
    const editor = editorRef.current
    const range = savedRangeRef.current
    if (!editor || !range) return []

    const paragraphs = getParagraphsForRange(range)

    if (paragraphs.length > 0) return paragraphs

    const paragraph = document.createElement("div")
    const { startContainer, startOffset, endContainer, endOffset } = range
    while (editor.firstChild) paragraph.appendChild(editor.firstChild)
    editor.appendChild(paragraph)
    range.setStart(startContainer === editor ? paragraph : startContainer, startOffset)
    range.setEnd(endContainer === editor ? paragraph : endContainer, endOffset)
    return [paragraph]
  }

  const applyParagraphPadding = (paddingTop: string) => {
    const range = savedRangeRef.current
    const editor = editorRef.current
    if (paragraphSpacingPx !== undefined) {
      if (!editor || !range || !editor.contains(range.startContainer) || !editor.contains(range.endContainer)) return
      normalizeLooseParagraphs(editor, range)
      const value = String(Math.round(Number.parseFloat(paddingTop) * 100) / 100)
      for (const paragraph of getParagraphsForRange(range)) {
        paragraph.setAttribute(PARAGRAPH_SPACING_ATTRIBUTE, value)
      }
      restoreSelection()
      handleInput()
      flushInput()
      syncParagraphSpacing(getParagraphsForRange(savedRangeRef.current ?? range))
      return
    }
    if (paddingTop === "0px" && (!range || !getParagraphsForRange(range).some(paragraph => paragraph.style.paddingTop))) return

    restoreSelection()
    const splitParagraphs = range ? splitSelectedBreakLines(range) : null
    const paragraphs = splitParagraphs ?? getSelectedParagraphs()
    paragraphs.forEach((paragraph) => {
      setTrackedParagraphStyle(paragraph, "paddingTop", paddingTop === "0px" ? "" : paddingTop)
    })
    restoreSelection()
    handleInput()
    flushInput()
  }

  const applyLineHeight = (lineHeight: string) => {
    restoreSelection()
    getSelectedParagraphs().forEach((paragraph) => {
      setTrackedParagraphStyle(paragraph, "lineHeight", lineHeight)
    })
    setSelectionLineHeight(lineHeight)
    handleInput()
    flushInput()
  }

  const handleCopy = (event: React.ClipboardEvent<HTMLDivElement>) => {
    if (paragraphSpacingPx === undefined) return
    const selection = window.getSelection()
    if (!selection?.rangeCount || selection.isCollapsed) return
    const range = selection.getRangeAt(0)
    const paragraphs = getParagraphsForRange(range)
    if (!paragraphs.length) return
    let capturedText = ""
    const copied = paragraphs.map(paragraph => {
      const part = document.createRange()
      part.selectNodeContents(paragraph)
      if (paragraph.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset)
      if (paragraph.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset)
      const fragment = part.cloneContents()
      capturedText += fragment.textContent ?? ""
      for (const br of Array.from(fragment.querySelectorAll("br"))) br.replaceWith("\n")
      return {
        text: fragment.textContent ?? "",
        spacing: parseParagraphSpacing(paragraph.getAttribute(PARAGRAPH_SPACING_ATTRIBUTE)) ?? paragraphSpacingPx,
      }
    })
    if (capturedText !== range.toString()) return
    const richCopy = document.createElement("div")
    richCopy.appendChild(range.cloneContents())
    event.clipboardData.setData("text/html", removeTextParagraphSpacing(richCopy.innerHTML))
    event.clipboardData.setData("text/plain", copied.map(paragraph => paragraph.text).join("\n"))
    event.clipboardData.setData(paragraphClipboardType, JSON.stringify(copied))
    event.preventDefault()
  }

  const pasteParagraphs = (payload: string, range: Range) => {
    const editor = editorRef.current
    if (!editor || !payload || paragraphSpacingPx === undefined) return false
    let records: unknown
    try {
      records = JSON.parse(payload)
    } catch {
      return false
    }
    if (!Array.isArray(records) || !records.length || !records.every(record =>
      record && typeof record.text === "string" && typeof record.spacing === "number" &&
      Number.isFinite(record.spacing) && record.spacing >= 0 && record.spacing <= 200
    )) return false

    range.deleteContents()
    normalizeLooseParagraphs(editor, range)
    const paragraph = getParagraphsForRange(range)[0]
    const inserted = records.map(record => {
      const block = document.createElement("p")
      block.setAttribute(PARAGRAPH_SPACING_ATTRIBUTE, String(record.spacing))
      record.text.split("\n").forEach((line: string, index: number) => {
        if (index > 0) block.appendChild(document.createElement("br"))
        block.append(line)
      })
      if (!record.text) block.appendChild(document.createElement("br"))
      return block
    })
    if (paragraph) {
      const trailing = range.cloneRange()
      trailing.setEnd(paragraph, paragraph.childNodes.length)
      const rest = trailing.extractContents()
      paragraph.after(...inserted)
      if (rest.textContent || rest.querySelector("img,hr")) {
        const suffix = paragraph.cloneNode(false) as HTMLElement
        suffix.removeAttribute("id")
        suffix.appendChild(rest)
        inserted[inserted.length - 1].after(suffix)
      }
      if (!paragraph.textContent && !paragraph.querySelector("img,hr")) paragraph.remove()
    } else {
      if (range.startContainer === editor) {
        const fragment = document.createDocumentFragment()
        fragment.append(...inserted)
        range.insertNode(fragment)
      } else {
        editor.append(...inserted)
      }
    }
    range.selectNodeContents(inserted[inserted.length - 1])
    range.collapse(false)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    savedRangeRef.current = range.cloneRange()
    handleInput()
    flushInput()
    return true
  }

  const handlePaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const selected = window.getSelection()
    const clipboardRange = selected?.rangeCount ? selected.getRangeAt(0) : null
    if (clipboardRange && pasteParagraphs(e.clipboardData.getData(paragraphClipboardType), clipboardRange)) return
    let text = e.clipboardData.getData("text/plain");
    if (!text && navigator.clipboard) {
      try { text = await navigator.clipboard.readText(); } catch {}
    }
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const fragment = document.createDocumentFragment();
    text.split("\n").forEach((line, index) => {
      if (index > 0) fragment.appendChild(document.createElement("br"));
      fragment.appendChild(document.createTextNode(line));
    });
    range.insertNode(fragment);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    handleInput();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (paragraphSpacingPx === undefined && e.key === "Backspace" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      const selection = window.getSelection()
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null
      const paragraph = range?.collapsed ? getParagraphsForRange(range)[0] : null
      if (range && paragraph && Number.parseFloat(paragraph.style.paddingTop) > 0 && paragraph.contains(range.startContainer)) {
        const before = document.createRange()
        before.selectNodeContents(paragraph)
        before.setEnd(range.startContainer, range.startOffset)
        const fragment = before.cloneContents()
        if (!fragment.textContent && !fragment.querySelector("br,img,hr")) {
          e.preventDefault()
          savedRangeRef.current = range.cloneRange()
          applyParagraphPadding("0px")
          setParagraphPadding("0")
          return
        }
      }
    }

    if (e.ctrlKey || e.metaKey) {
      switch (e.key?.toLowerCase()) {
        case "z":
          e.preventDefault()
          if (e.shiftKey) redo()
          else undo()
          break
        case "y":
          e.preventDefault()
          redo()
          break
        case "b":
          e.preventDefault()
          document.execCommand("bold")
          handleInput()
          break
        case "i":
          e.preventDefault()
          document.execCommand("italic")
          handleInput()
          break
        case "u":
          e.preventDefault()
          document.execCommand("underline")
          handleInput()
          break
      }
    }
  }

  const selectedFontValue = TEXT_FONT_FAMILIES.find(font => fontLabel(font) === selectionFont) ?? ""

  return (
    <div className={inline ? "contents" : "relative w-full"}>
      <div
        ref={editorRef}
        contentEditable
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        onPaste={handlePaste}
        onCopy={handleCopy}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          flushInput()
          setTimeout(() => {
            const active = document.activeElement
            if (active && (editorRef.current?.contains(active) || toolbarRef.current?.contains(active) ||
                (sidebarFormatting && !active.closest("[contenteditable=true]") && active.closest(".eb-properties, [data-radix-popper-content-wrapper]")))) return
            setFocused(false)
            if (floating) setToolbarPosition(null)
          }, 0)
        }}
        style={{ minHeight: "min-content", outline: "none", ...style }}
        className={`${inline ? "inline empty:inline-block empty:min-w-3" : "px-3 py-2"} ${className || ""}`}
      />

      {/* Toolbar */}
      {typeof document !== "undefined" && isSelected && (focused || keepFormattingVisible) && (!sidebarFormatting || formattingHost?.isConnected) && (!floating || toolbarPosition) && createPortal(
        <div
          ref={toolbarRef}
          aria-label="Rich text formatting toolbar"
          className={formattingHost
            ? `grid w-full gap-2 ${inTextSection ? "" : "rounded-lg border border-slate-200 bg-white p-3"}`
            : `grid w-64 max-w-full gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-lg z-[10000] ${floating ? "fixed" : "mt-2"}`}
          style={floating && toolbarPosition
            ? { top: toolbarPosition.top, left: toolbarPosition.left, maxWidth: "calc(100vw - 16px)" }
            : undefined}
          tabIndex={-1}
          onMouseDown={event => {
            saveSelection()
            if ((event.target as Element).closest("button")) event.preventDefault()
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <h3 className="text-xs font-semibold text-slate-900">{inTextSection ? "Selection formatting" : "Text formatting"}</h3>
          <select
            aria-label="Selection font family"
            title="Font family for selected text"
            className={typographyControl}
            value={selectedFontValue}
            onChange={e => applyTypography("fontFamily", e.currentTarget.value)}
          >
            <option value="" disabled>{selectionFont || "Font family"}</option>
            {TEXT_FONT_FAMILIES.map(font => <option key={font} value={font}>{fontLabel(font)}</option>)}
          </select>
          <div className="grid grid-cols-2 items-center gap-2">
            <PixelInput label="Selection font size" placeholder="Size" value={selectionSize}
              options={fontSizes} onCommit={value => applyTypography("fontSize", value)} />
            <PixelInput label="Line height for selected paragraph" placeholder="Line height" value={selectionLineHeight}
              options={lineHeights} onCommit={applyLineHeight} />
          </div>
          <div className="flex items-center gap-2">
            <input ref={selectionColorInputRef} type="color"
              aria-label={inTextSection ? "Selection color" : "Text color"}
              title={selectionColors.join(", ") || "Text color"}
              className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-slate-200 bg-white p-0.5"
              onFocus={saveSelection} />
            <input type="text" spellCheck={false} autoComplete="off"
              aria-label="Selection color hex"
              aria-invalid={selectionHexError}
              disabled={!hasTextSelection}
              placeholder={selectionColors.length > 1 ? "Mixed" : "#RRGGBB"}
              value={selectionHexDraft ?? (selectionColors.length === 1 ? selectionColors[0].toUpperCase() : "")}
              className={`${typographyControl} font-mono disabled:opacity-50 aria-invalid:border-red-500`}
              onChange={event => {
                setSelectionHexDraft(event.currentTarget.value)
                setSelectionHexError(false)
              }}
              onKeyDown={event => {
                if (event.key === "Escape") {
                  setSelectionHexDraft(null)
                  setSelectionHexError(false)
                } else if (event.key === "Enter") {
                  event.preventDefault()
                  event.currentTarget.blur()
                }
              }}
              onBlur={event => {
                if (selectionHexDraft === null) return
                const digits = event.currentTarget.value.trim().replace(/^#/, "")
                if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(digits)) {
                  setSelectionHexError(true)
                  return
                }
                const expanded = digits.length === 3 ? digits.replace(/./g, digit => digit + digit) : digits
                setSelectionHexDraft(null)
                setSelectionHexError(false)
                applyColor(`#${expanded.toLowerCase()}`)
              }} />
          </div>
          {selectionPresets && <div role="group" aria-label="Text color presets" className="flex flex-wrap items-center gap-1">
            {selectionPresets.map(({ name, hex }) => (
              <button key={name} type="button" title={`${name} (${hex})`} aria-label={name}
                disabled={!hasTextSelection}
                aria-pressed={selectionColors.length === 1 && selectionColors[0].toLowerCase() === hex.toLowerCase()}
                className="grid h-7 w-7 place-items-center rounded-md hover:bg-slate-100 disabled:opacity-40 aria-pressed:ring-1 aria-pressed:ring-blue-500"
                onClick={() => applyColor(hex)}>
                <span className="h-4 w-4 rounded-full ring-1 ring-inset ring-black/10" style={{ backgroundColor: hex }} />
              </button>
            ))}
          </div>}
          {selectionHexError && <p role="alert" className="text-xs text-red-600">Enter a 3- or 6-digit hex color.</p>}
          <div className="flex flex-wrap items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
            {[
              { label: "Bold", Icon: Bold, action: () => applyFormattingCommand("bold") },
              { label: "Italic", Icon: Italic, action: () => applyFormattingCommand("italic") },
              { label: "Underline", Icon: Underline, action: () => applyFormattingCommand("underline") },
              { label: "Insert or edit link", Icon: Link, action: LinkifyText },
              { label: "Superscript", Icon: Superscript, action: () => toggleScript("superscript") },
              { label: "Subscript", Icon: Subscript, action: () => toggleScript("subscript") },
            ].map(({ label, Icon, action }) => (
              <button key={label} type="button" title={label} aria-label={label} aria-pressed={label === "Bold" ? boldActive : undefined}
                className="grid h-7 w-7 place-items-center rounded text-slate-700 hover:bg-white hover:text-slate-950 aria-pressed:bg-blue-100 aria-pressed:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
                onClick={action}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <label title={paragraphSpacingPx === undefined ? "Space above selected paragraph" : "Space after selected paragraphs"} className="flex min-w-0 flex-1 items-center gap-2 text-xs text-slate-600">
              <ArrowUpDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="grow">Paragraph spacing</span>
              <input
                type="number"
                min="0"
                max="200"
                step="any"
                value={paragraphPadding}
                placeholder={mixedParagraphSpacing ? "Mixed" : undefined}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    e.currentTarget.blur()
                  }
                }}
                onBlur={e => {
                  if (!paragraphPaddingDirty.current) return
                  paragraphPaddingDirty.current = false
                  const field = e.currentTarget
                  const padding = !field.validity.badInput && field.value === "" ? 0 : field.valueAsNumber
                  if (Number.isFinite(padding) && padding >= 0 && padding <= 200) {
                    setParagraphPadding(String(padding))
                    applyParagraphPadding(`${padding}px`)
                  } else {
                    const range = savedRangeRef.current
                    syncParagraphSpacing(range ? getParagraphsForRange(range) : [])
                  }
                }}
                onChange={e => {
                  paragraphPaddingDirty.current = true
                  setParagraphPadding(e.target.value)
                }}
                className={`${typographyControl} max-w-14`}
                aria-label={paragraphSpacingPx === undefined ? "Space above selected paragraph in pixels" : "Space after selected paragraphs in pixels"}
              />
              px
            </label>
            <button
              type="button"
              title="Reset paragraph spacing"
              aria-label="Reset paragraph spacing"
              className="grid h-7 w-7 shrink-0 place-items-center rounded text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                paragraphPaddingDirty.current = false
                setParagraphPadding("0")
                applyParagraphPadding("0px")
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>,
        formattingHost ?? (floating ? document.body : editorRef.current?.parentElement ?? document.body),
      )}

      {/* Link insert dialog */}
      {linkDialog.open && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="bg-white rounded-lg shadow-xl p-5 w-80 space-y-3">
            <h3 className="font-semibold text-sm text-gray-800">{pendingLinkRef.current ? "Edit link" : "Insert link"}</h3>
            <div>
              <label className="text-xs text-gray-600 block mb-1">URL <span className="text-red-500">*</span></label>
              <input
                autoFocus
                type="url"
                aria-label="Link URL"
                aria-invalid={linkError}
                className="w-full border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="https://example.com"
                value={linkDialog.url}
                onChange={(e) => { setLinkError(false); setLinkDialog(d => ({ ...d, url: e.target.value })); }}
                onKeyDown={(e) => { if (e.key === "Enter") applyLink(); if (e.key === "Escape") setLinkDialog({ open: false, url: "", title: "" }); }}
              />
            </div>
            <div>
              <label className="text-xs text-gray-600 block mb-1">Title <span className="text-gray-400">(optional — tooltip on hover)</span></label>
              <input
                type="text"
                className="w-full border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder='e.g. "Visit our website"'
                value={linkDialog.title}
                onChange={(e) => setLinkDialog(d => ({ ...d, title: e.target.value }))}
                onKeyDown={(e) => { if (e.key === "Enter") applyLink(); if (e.key === "Escape") setLinkDialog({ open: false, url: "", title: "" }); }}
              />
            </div>
            {linkError && <p role="alert" className="text-xs text-red-600">Enter a valid web, email, or phone URL.</p>}
            <div className="flex justify-end gap-2 pt-1">
              {pendingLinkRef.current && (
                <button type="button" className="mr-auto text-xs text-red-600" onClick={() => applyLink(true)}>
                  Remove link
                </button>
              )}
              <button
                type="button"
                className="px-3 py-1.5 text-xs rounded border text-gray-600 hover:bg-gray-50"
                onClick={() => setLinkDialog({ open: false, url: "", title: "" })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-3 py-1.5 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                disabled={!linkDialog.url.trim()}
                onClick={() => applyLink()}
              >
                {pendingLinkRef.current ? "Save" : "Insert"}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
