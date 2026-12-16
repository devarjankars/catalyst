"use client"
import JSZip from "jszip"
import { generateEmailHTML } from "./email-generator"
import type { EmailComponent } from "@/types/email-builder"
import { DomUtils, parseDocument } from "htmlparser2"
import { reviewMarkup } from "./email-review"
import { prepareEmailHtml } from "./email-dark-mode"
import { normalizeHtmlImageSrcs } from "./asset-url"

export function prepareOptionHtml(
  sourceHtml: string | undefined,
  components: EmailComponent[],
  preHeaderText?: string,
): string {
  const html = prepareEmailHtml(sourceHtml || generateEmailHTML(components, preHeaderText))
  const assetBaseUrl =
    (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_EMAIL_ASSET_BASE_URL) ||
    (typeof window !== "undefined" ? window.location.origin : "")

  return assetBaseUrl ? normalizeHtmlImageSrcs(html, assetBaseUrl) : html
}

/** Returns a clean file extension from any URL (handles Firebase Storage query strings). */
function getImageExtension(url: string): string {
  try {
    // Strip query string before extracting extension
    const pathname = new URL(url).pathname
    const ext = pathname.split(".").pop()?.toLowerCase() || "png"
    // Only allow known image extensions
    return ["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext) ? ext : "png"
  } catch {
    // Relative URL — just split on . and strip query
    const ext = url.split(".").pop()?.split(/[#?]/)[0]?.toLowerCase() || "png"
    return ["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext) ? ext : "png"
  }
}

/** Returns true for URLs we can actually fetch as blobs (absolute http/https). */
function isFetchableUrl(url: string): boolean {
  return url.startsWith("http://") || url.startsWith("https://")
}

async function fetchImageAsBlob(url: string): Promise<Blob> {
  // Try direct fetch first (works when CORS is configured on the server)
  try {
    const response = await fetch(url, { mode: "cors", cache: "no-store" })
    if (response.ok) return await response.blob()
  } catch {
    // Fall through to proxy
  }

  // Fallback: proxy through our own API to bypass CORS restrictions
  const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(url)}`
  const response = await fetch(proxyUrl)
  if (!response.ok) throw new Error(`Failed to fetch image: ${url}`)
  return await response.blob()
}

export interface PreparedEmailOption {
  name: string
  html: string
}

export async function exportToZip(
  options: PreparedEmailOption[],
  templateName: string = "email-template",
  separateFolders = false,
) {
  const zip = new JSZip()
  const folderName = templateName.replace(/\.zip$/i, "")
  const rootFolder = zip.folder(folderName)!
  const sharedImages = new Map<string, string>()
  let imageCounter = 0

  for (const option of options) {
    const folder = separateFolders ? rootFolder.folder(option.name)! : rootFolder
    const images = folder.folder("images")!
    const downloaded = separateFolders ? new Map<string, string>() : sharedImages
    const doc = parseDocument(reviewMarkup(option.html), { withStartIndices: true })
    const imageNodes = DomUtils.findAll(node => node.name === "img" ||
      (node.name === "source" && !!node.attribs.srcset &&
        node.parent !== null && "name" in node.parent && node.parent.name === "picture"), doc.children)
    const replacements: { offset: number; original: string; local: string }[] = []

    async function packageSource(src: string, offset: number) {
      if (/^data:image\//i.test(src)) return src
      try {
        const base = process.env.NEXT_PUBLIC_EMAIL_ASSET_BASE_URL || window.location.origin
        const source = new URL(src, base).href
        if (!src || !isFetchableUrl(source)) throw new Error("Unsupported image source")
        if (!downloaded.has(source)) {
          const blob = await fetchImageAsBlob(source)
          if (!blob.size || (blob.type && !/^(?:image\/|application\/octet-stream$)/i.test(blob.type))) {
            throw new Error("The download did not contain an image")
          }
          const name = `image-${imageCounter++}.${getImageExtension(source)}`
          images.file(name, blob)
          downloaded.set(source, `./images/${name}`)
        }
        return downloaded.get(source)!
      } catch {
        throw new Error(`Could not package image in ${option.name} (line ${option.html.slice(0, offset).split("\n").length}): ${src || "missing source"}. Check the image and try again.`)
      }
    }

    for (const image of imageNodes) {
      const offset = image.startIndex ?? 0
      const original = option.html.slice(offset).match(/^<(?:img|source)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/i)?.[0]
      if (!original) throw new Error(`Could not locate an image in the reviewed HTML for ${option.name}.`)

      const attributes: Record<string, string> = {}
      const src = image.attribs.src?.trim() ?? ""
      if (image.name === "img" && !/^data:image\//i.test(src)) attributes.src = await packageSource(src, offset)
      if (image.attribs.srcset) {
        const candidates: string[] = []
        // URLs may contain commas, including data URLs. A trailing comma
        // terminates a URL with no density descriptor.
        const sourceSet = /[^\s,][^\s]*|,/g
        const list = image.attribs.srcset
        let match: RegExpExecArray | null
        while ((match = sourceSet.exec(list))) {
          if (match[0] === ",") continue
          const url = match[0].replace(/,+$/, "")
          let descriptor = ""
          if (url === match[0]) {
            const separator = list.indexOf(",", sourceSet.lastIndex)
            const end = separator === -1 ? list.length : separator
            descriptor = list.slice(sourceSet.lastIndex, end).trim()
            sourceSet.lastIndex = end + 1
          }
          candidates.push([await packageSource(url, offset), descriptor].filter(Boolean).join(" "))
        }
        attributes.srcset = candidates.join(", ")
      }
      const local = original.replace(/("[^"]*"|'[^']*')|(\s+(src|srcset)\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
        (match, quoted, prefix, name: string) => {
          const value = quoted ? undefined : attributes[name.toLowerCase()]
          return value === undefined ? match : `${prefix}"${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`
        })
      replacements.push({ offset, original, local })
    }

    let html = option.html
    for (const { offset, original, local } of replacements.reverse()) {
      html = html.slice(0, offset) + local + html.slice(offset + original.length)
    }
    folder.file(separateFolders || options.length === 1 ? "index.html" : `${option.name}.html`, html)
  }

  // Generate ZIP and trigger download
  const zipBlob = await zip.generateAsync({ type: "blob" })
  const url = URL.createObjectURL(zipBlob)

  let fileName = templateName || "email-template"
  if (!fileName.endsWith(".zip")) {
    fileName = `${fileName}.zip`
  }

  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  URL.revokeObjectURL(url)
}