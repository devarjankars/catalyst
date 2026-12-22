"use server"

import { headingParts, type ItalicRange } from './heading-italics';
import { colorParts, type CopyColors, type ColorRange } from './variable-colors';
import { variableOptionLabel } from './variable-option-label';
import { Document, Page, View, Text, StyleSheet, Image, Font, pdf } from '@react-pdf/renderer'
import { PDFDocument } from 'pdf-lib'
import https from 'https'
import http from 'http'
import { getSenderRowSeparator } from './sender-table-layout'

Font.register({
  family: 'Helvetica',
  fonts: [
    { src: 'https://cdn.jsdelivr.net/npm/@react-pdf/fonts@3.0.0/Helvetica/Helvetica-Regular.ttf' },
    { src: 'https://cdn.jsdelivr.net/npm/@react-pdf/fonts@3.0.0/Helvetica/Helvetica-Bold.ttf', fontWeight: 'bold' },
    { src: 'https://cdn.jsdelivr.net/npm/@react-pdf/fonts@3.0.0/Helvetica/Helvetica-Oblique.ttf', fontStyle: 'italic' },
    { src: 'https://cdn.jsdelivr.net/npm/@react-pdf/fonts@3.0.0/Helvetica/Helvetica-BoldOblique.ttf', fontWeight: 'bold', fontStyle: 'italic' },
  ],
})

const styles = StyleSheet.create({
  page: {
    padding: 20,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#000',
    backgroundColor: '#fff',
  },
  pageWide: {
    padding: 20,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#000',
    backgroundColor: '#f3f4f6',
  },
  title: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#006937',
    marginBottom: 8,
  },
  heading: {
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  normalText: {
    fontSize: 10,
    marginBottom: 2,
  },
  boldLabel: {
    fontWeight: 'bold',
    marginRight: 6,
  },
  table: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'solid',
    fontSize: 9,
    marginBottom: 16,
  },
  tableHeader: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'solid',
    padding: 6,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#FF66CC',
  },
  tableCell: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'solid',
    padding: 6,
  },
  tableCellCenter: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'solid',
    padding: 6,
    textAlign: 'left',
    justifyContent: 'center',
  },
  thirdPartyRow: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginBottom: 3,
  },
  bracketImage: {
    width: 25,
    height: 25,
  },
  thirdPartyText: {
    textAlign: 'center',
    color: '#FF66CC',
    fontSize: 10,
  },
  altNameTable: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderStyle: 'solid',
  },
  altNameHeader: {
    fontSize: 18,
    textAlign: 'center',
    fontWeight: 'bold',
    marginBottom: 12,
    paddingBottom: 16,
  },
  altNameCell: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderStyle: 'solid',
    padding: 12,
    width: '50%',
  },
  altNameImageCell: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderStyle: 'solid',
    padding: 12,
    width: '50%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  altNameImage: {
    maxHeight: 120,
    maxWidth: '100%',
  },
  altNamePlaceholder: {
    width: 80,
    height: 80,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  altNamePlaceholderText: {
    fontSize: 10,
    color: '#d1d5db',
  },
  altNameValue: {
    fontSize: 13,
    color: '#000',
  },
  altNameNoValue: {
    fontSize: 13,
    color: '#d1d5db',
    fontStyle: 'italic',
  },
  emailNameTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#006937',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  previewLabel: {
    fontSize: 10,
    color: '#666',
    fontStyle: 'italic',
  },
  headerDetailRow: {
    flexDirection: 'row',
    marginBottom: 2,
    fontSize: 10,
  },
  headerDetailLabel: {
    fontWeight: 'bold',
    marginRight: 4,
    color: '#000',
  },
  headerDetailValue: {
    color: '#000',
  },
  headerDetailValueVar: {
    color: '#FF66CC',
  },
  headerContainer: {
    backgroundColor: '#fff',
    paddingTop: 10,
    paddingBottom: 20,
    marginBottom: 10,
  },
  headerInner: {
    marginLeft: 20,
    width: 'fit-content',
    borderWidth: 1,
    borderColor: '#000',
    borderStyle: 'solid',
    padding: 5,
    marginBottom: 10,
    fontSize: 13,
    color: '#000',
    fontWeight: 'bold',
  },
  headerDetailsWrapper: {
    borderTopWidth: 1,
    borderTopColor: '#000',
    borderTopStyle: 'solid',
    marginLeft: 20,
    marginRight: 20,
    fontFamily: 'Helvetica',
    fontSize: 11,
    lineHeight: 1.5,
    paddingTop: 20,
  },
})

interface HeaderDetail {
  name: string
  value: string
}

function coloredText(value: string, ranges?: ColorRange[]) {
  return colorParts(value, ranges).map((part, i) => part.color
    ? <Text key={i} style={{ color: part.color }}>{part.text}</Text> : part.text)
}

function headingText(text: string, ranges?: ItalicRange[]) {
  return headingParts(text, ranges).map((part, i) => part.italic
    ? <Text key={i} style={{ fontStyle: 'italic' }}>{part.text}</Text> : part.text)
}

interface VariableSection extends CopyColors {
  headingItalics?: ItalicRange[]
  heading: string
  options: string[] | Array<CopyColors & { fromEmail: string; friendlyNames: string[] }>
  structure: 'normal' | 'table' | 'third-party-placeholder'
  listText?: string | null
}

interface AltNameImage {
  name: string
  value: string
}

function HeaderDetails({ details }: { details: HeaderDetail[] }) {
  return (
    <View style={styles.headerContainer}>
      <View style={styles.headerInner}>Email Header Details</View>
      <View style={styles.headerDetailsWrapper}>
        {details.map((detail, idx) => (
          <View key={idx} style={styles.headerDetailRow}>
            <Text style={styles.headerDetailLabel}>{detail.name}: </Text>
            <Text style={[
              detail.value.includes('[') || detail.value.includes(']') ? styles.headerDetailValueVar : styles.headerDetailValue,
              detail.name.toLowerCase() === 'preheader' ? { fontWeight: 'bold' } : {},
            ]}>
              {detail.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function VariableCopySection({ data, emailName, headingColor, projectTitleColor, fontColor, titleItalics }: { data: VariableSection[]; emailName: string; headingColor?: string; projectTitleColor?: string; fontColor?: string; titleItalics?: ItalicRange[] }) {
  const accent = headingColor || '#FF66CC'

  const renderNormalSection = (section: VariableSection) => {
    const listLabel = section.listText ?? 'Option'
    const options = section.options as string[]
    return (
      <View key={section.heading} style={{ marginBottom: 16 }}>
        {section.structure !== 'third-party-placeholder' && (
          <Text style={{ ...styles.heading, color: accent }}>{headingText(section.heading, section.headingItalics)}</Text>
        )}
        {options.map((opt, index) => ({ opt, index })).filter(({ opt }) => opt.trim()).map(({ opt, index }, i) => (
          <Text key={i} style={fontColor ? [styles.normalText, { color: fontColor }] : styles.normalText}>
            <Text style={styles.boldLabel}>{variableOptionLabel(listLabel, i)}:</Text>
            <Text>{coloredText(opt, section.textColors?.[index])}</Text>
          </Text>
        ))}
      </View>
    )
  }

  const renderTableSection = (section: VariableSection) => {
    const options = section.options as Array<CopyColors & { fromEmail: string; friendlyNames: string[] }>
    return (
      <View key={section.heading} style={styles.table}>
        {!!section.headingItalics?.length && <Text style={{ ...styles.heading, color: accent }}>{headingText(section.heading, section.headingItalics)}</Text>}
        <View style={{ flexDirection: 'row', backgroundColor: '#f9f9f9' }}>
          <View style={[styles.tableHeader, { width: '50%' }]}><Text>Friendly From Name</Text></View>
          <View style={[styles.tableHeader, { width: '50%' }]}><Text>From email address</Text></View>
        </View>
        {options.map((row, rowIdx) => {
          const separator = getSenderRowSeparator(rowIdx, options.length)
          const borderTopWidth = rowIdx > 0 && getSenderRowSeparator(rowIdx - 1, options.length) === 'double'
            ? 0
            : undefined
          const cellStyle = separator === 'normal'
            ? { borderTopWidth }
            : { borderBottomWidth: 0, borderTopWidth }
          return (
            <View key={rowIdx}>
              <View style={{ width: '100%', flexDirection: 'row' }}>
                <View style={[styles.tableCell, { width: '50%', paddingLeft: 8 }, cellStyle]}>
                  {row.friendlyNames.map((name, nameIdx) => (
                    <Text key={nameIdx} style={{ marginBottom: 3, color: fontColor }}>
                      <Text style={{ fontWeight: 'bold', marginRight: 4 }}>{nameIdx + 1}.</Text>
                      {coloredText(name, row.textColors?.[nameIdx])}
                    </Text>
                  ))}
                </View>
                <View style={[styles.tableCellCenter, { width: '50%', paddingLeft: 25 }, cellStyle]}><Text style={{ color: fontColor }}>{coloredText(row.fromEmail, row.textColors?.email)}</Text></View>
              </View>
              {separator === 'double' && (
                <View style={{ width: '100%', flexDirection: 'row' }}>
                  <View style={{ width: '50%', height: 17, borderWidth: 1, borderColor: '#ddd' }} />
                  <View style={{ width: '50%', height: 17, borderWidth: 1, borderColor: '#ddd' }} />
                </View>
              )}
            </View>
          )
        })}
      </View>
    )
  }

  const renderThirdPartySection = (section: VariableSection) => {
    const options = section.options as string[]
    if (options.length === 0) return null
    return (
      <View key={section.heading} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        {!!section.headingItalics?.length && <Text style={{ ...styles.heading, color: accent }}>{headingText(section.heading, section.headingItalics)}</Text>}
        {options.map((op, idx) => (
          <View key={idx} style={styles.thirdPartyRow}>
            <Image src="/sqr_bracket_left.png" style={styles.bracketImage} />
            <Text style={fontColor ? [styles.thirdPartyText, { color: fontColor }] : styles.thirdPartyText}>{coloredText(op, section.textColors?.[idx])}</Text>
            <Image src="/sqr_bracket_right.png" style={styles.bracketImage} />
          </View>
        ))}
      </View>
    )
  }

  return (
    <View style={styles.page}>
      <Text style={[styles.title, { color: projectTitleColor || '#006937', marginBottom: 16 }]}>{headingText(emailName, titleItalics)}</Text>
      <Text style={{ ...styles.heading, color: accent, marginBottom: 18 }}>
        Variable Copy
      </Text>
      {data.map((section, index) => {
        switch (section.structure) {
          case 'table':
            return renderTableSection(section)
          case 'third-party-placeholder':
            return renderThirdPartySection(section)
          default:
            return renderNormalSection(section)
        }
      })}
    </View>
  )
}

function AltNamePageSection({ data, emailName }: { data: { images: AltNameImage[]; headingColor?: string } | AltNameImage[]; emailName?: string }) {
  const images = Array.isArray(data) ? data : (data?.images ?? [])
  const headingColor = (!Array.isArray(data) && data?.headingColor) ? data.headingColor : '#006836'

  return (
    <View style={styles.page}>
      <View style={{ marginBottom: 12, paddingBottom: 16 }}>
        <Text style={{ ...styles.altNameHeader, color: headingColor }}>ALT-Text for HTML version</Text>
      </View>
      <View style={styles.altNameTable}>
        {images.length === 0 ? (
          <View style={{ flexDirection: 'row' }}>
            <View style={{ ...styles.altNameCell, flex: 1, alignItems: 'center', padding: 32 }}>
              <Text style={{ fontSize: 12, fontStyle: 'italic', color: '#9ca3af' }}>No images selected for alt text.</Text>
            </View>
          </View>
        ) : (
          images.map((img, idx) => (
            <View key={idx} style={{ flexDirection: 'row' }}>
              <View style={styles.altNameImageCell}>
                {img.name ? (
                  <Image src={img.name} style={styles.altNameImage} />
                ) : (
                  <View style={styles.altNamePlaceholder}>
                    <Text style={styles.altNamePlaceholderText}>No Image</Text>
                  </View>
                )}
              </View>
              <View style={styles.altNameCell}>
                <Text style={img.value ? styles.altNameValue : styles.altNameNoValue}>
                  {img.value || 'No description provided'}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>
    </View>
  )
}

// ─── Utility stubs kept for backward compat (no longer used in PDF rendering) ─

async function fetchImageAsBase64(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const timeoutMs = 15000
    const client = url.startsWith('https') ? https : http
    const req = client.get(url, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        const buf = Buffer.concat(chunks)
        const mime = res.headers['content-type'] || 'image/png'
        resolve(`data:${mime};base64,${buf.toString('base64')}`)
      })
      res.on('error', () => resolve(null))
    })
    req.on('error', (err) => {
      resolve(null)
    })
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
    req.setTimeout(timeoutMs)
  })
}

async function inlineImagesInHtml(html: string, baseUrl: string): Promise<string> {
  const srcPattern = /(<img[^>]+src=["'])([^"']+)(["'])/gi
  const matches: Array<{ full: string; prefix: string; src: string; suffix: string }> = []
  let m: RegExpExecArray | null
  while ((m = srcPattern.exec(html)) !== null) {
    matches.push({ full: m[0], prefix: m[1], src: m[2], suffix: m[3] })
  }
  for (const match of matches) {
    let { src } = match
    if (src.startsWith('data:')) continue
    if (src.startsWith('/')) src = `${baseUrl}${src}`
    else if (!src.startsWith('http')) src = `${baseUrl}/${src}`
    const dataUri = await fetchImageAsBase64(src)
    if (dataUri) html = html.replace(match.full, `${match.prefix}${dataUri}${match.suffix}`)
  }
  return html
}

export async function generateCombinedPdfReactPdf(params: {
  // Screenshot images (base64 PNG) — captured client-side via html2canvas
  desktopImageBase64?:  string;
  desktopImagesBase64?: string[];
  mobileImageBase64?:   string;
  mobileImagesBase64?:  string[];
  variableCopyData?: { data: VariableSection[]; emailname: string; headingColor?: string; projectTitleColor?: string; fontColor?: string; titleItalics?: ItalicRange[] }
  altNameData?: { data: { images: AltNameImage[]; headingColor?: string } | AltNameImage[]; emailName?: string }
  emailName: string
  desktopWidthOverride?: string
  mobileWidthOverride?: string
}): Promise<Buffer> {
  // ── Helper: render a single email image page ──────────────────────────────
  // Page width = 640pt (600pt email + 40pt margins), height = tall enough for full email
  const EMAIL_PAGE_WIDTH  = 640;  // pt — matches 600px email + small margins
  const EMAIL_PAGE_HEIGHT = 2400; // pt — tall enough for long emails (A4 = 842pt)
  const MOBILE_PAGE_WIDTH = 415;  // pt — matches 375px mobile + small margins

  const EmailImagePage = ({
    imageBase64,
    title,
    label,
    isMobile = false,
  }: {
    imageBase64: string;
    title: string;
    label: string;
    isMobile?: boolean;
  }) => {
    const pageW = isMobile ? MOBILE_PAGE_WIDTH : EMAIL_PAGE_WIDTH;
    return (
      <Page size={[pageW, EMAIL_PAGE_HEIGHT]} style={{ padding: 20, backgroundColor: '#fff' }}>
        <View style={{ marginBottom: 6 }}>
          <Text style={{ ...styles.emailNameTitle, fontSize: 10 }}>{title}</Text>
          <Text style={{ ...styles.previewLabel, fontSize: 8 }}>{label}</Text>
        </View>
        <Image
          src={imageBase64}
          style={{
            width: pageW - 40,  // full page width minus padding
            objectFit: 'contain',
          }}
        />
      </Page>
    );
  };

  const doc = (
    <Document>
      {params.variableCopyData && (
        <Page size="A4" style={styles.page}>
          <VariableCopySection
            data={params.variableCopyData.data}
            emailName={params.variableCopyData.emailname}
            titleItalics={params.variableCopyData.titleItalics}
            headingColor={params.variableCopyData.headingColor}
            projectTitleColor={params.variableCopyData.projectTitleColor}
            fontColor={params.variableCopyData.fontColor}
          />
        </Page>
      )}
      {params.altNameData && (
        <Page size="A4" style={styles.page}>
          <AltNamePageSection data={params.altNameData.data} emailName={params.altNameData.emailName} />
        </Page>
      )}

      {/* Desktop view — single */}
      {params.desktopImageBase64 && (
        <EmailImagePage
          imageBase64={params.desktopImageBase64}
          title={params.emailName}
          label="Desktop View"
        />
      )}
      {/* Desktop view — three options */}
      {params.desktopImagesBase64?.map((img, i) => img ? (
        <EmailImagePage
          key={`desk-${i}`}
          imageBase64={img}
          title={params.emailName}
          label={`Desktop View — Option ${i + 1}`}
        />
      ) : null)}

      {/* Mobile view — single */}
      {params.mobileImageBase64 && (
        <EmailImagePage
          imageBase64={params.mobileImageBase64}
          title={params.emailName}
          label="Mobile View"
          isMobile={true}
        />
      )}
      {/* Mobile view — three options */}
      {params.mobileImagesBase64?.map((img, i) => img ? (
        <EmailImagePage
          key={`mob-${i}`}
          imageBase64={img}
          title={params.emailName}
          label={`Mobile View — Option ${i + 1}`}
          isMobile={true}
        />
      ) : null)}
    </Document>
  )

  const blob = await pdf(doc).toBlob()
  return Buffer.from(await blob.arrayBuffer())
}

export async function mergePdfBuffers(pdfBuffers: Buffer[]): Promise<Buffer> {
  const mergedPdf = await PDFDocument.create()
  for (const buffer of pdfBuffers) {
    const pdfDoc = await PDFDocument.load(buffer)
    const copiedPages = await mergedPdf.copyPages(pdfDoc, pdfDoc.getPageIndices())
    copiedPages.forEach(p => mergedPdf.addPage(p))
  }
  return Buffer.from(await mergedPdf.save())
}
