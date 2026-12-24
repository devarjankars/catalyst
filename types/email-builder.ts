import type { BrandId } from "./template"

export interface EmailComponent {
  id: string
  type: "text" | "elzonris-trademark-info" | "image" | "button" | "divider" | "design-shape" | "section" | "custom" | "cta-button" | "footer-links" | "footer-links(3)" | "isi" | "sisi" | "bullet-list" | "header-image" | "Salutation" | "footer-tokens" | "orsedu-footer" | "orserdu-footer" | "chevron-divider" | "footer-link-2" | "image-with-link" | "ferring-footer" | "raw-html" | "elzonris-isi" | "footer-link-3" | "footer-with-Preferences" | "elzonris-divider" | "elzonris-brand-logo" | "elzonris-prescribing-info" | "elzonris-pi" | "elzonris-ref-abbr" | "elzonris-references" | "elzonris-abbreviations" | "elzonris-view-in-browser" | "orserdu-abbreviations" | "orserdu-references" | "orserdu-view-in-browser" | "orserdu-image-text-block" | "elzonris-image-text-block" | "email-footer" | "elzonris-footer-5-links" | "custom-text" | "tryvio-footer" | "tryvio-references" | "tryvio-abbreviations" | "tryvio-isi" | "tryvio-abbrev-ref" | "orserdu-isi-select" | "orserdu-emerald-stats" | "orserdu-isi-animated" | "orserdu-report-links" | "orserdu-highlight-box" | "elzonris-results" | "elzonris-comparison" | "elzonris-table" | "elzonris-highlight-box" | "geron-highlight-box" | "geron-isi" | "geron-abbreviations" | "geron-references" | "geron-footer"

  category: "basic" | "elzonris" | "custom" | "orserdu" | "ferring" | "geron" | "user-created" | "idorsia"

  results?: import("@/lib/elzonris-results").ResultItem[]
  resultHeadingSize?: string
  resultHeadingHeight?: string
  resultHeadingColor?: string
  resultBulletColor?: string
  resultLineColor?: string
  resultImageTextGap?: number
  resultDividerSpacing?: Partial<Record<"left" | "right" | "above" | "below", number>>
  elzonrisTable?: import("@/lib/elzonris-table").ElzonrisTable

  // Custom component properties
  isCustom?: boolean
  savedBlockBrand?: BrandId
  name?: string
  html?: string

  // Common properties
  padding?: string
  paddingEdited?: boolean
  displayType?: "all" | "mobile-only" | "desktop-only"


  // Section properties
  children?: EmailComponent[] | null
  backgroundColor?: string
  borderRadius?: string
  margin?: string
  maxWidth?: string
  direction?: "row" | "column"
  columns?: number
  isColumn?: boolean
  isHero?: boolean
  columnsType?: "equal" | "custom"
  gap?: string

  // Column-specific properties
  columnAlignment?: "left" | "center" | "right"
  columnVerticalAlignment?: "top" | "middle" | "bottom"
  columnWidth?: string
  columnMinHeight?: string

  // Divider properties
  dividerOrientation?: "horizontal" | "vertical"
  dividerStroke?: string
  dividerLength?: string

  // Text properties
  content?: string
  fontSize?: string
  color?: string
  textAlign?: "left" | "center" | "right"
  fontWeight?: "normal" | "bold" | "lighter"
  lineHeight?: string
  fontFamily?: string

  // Image properties
  src?: string
  alt?: string
  width?: string
  height?: string
  dataPlaceholder?: string

  // Button properties
  text?: string
  href?: string
  linkTitle?: string
  buttonPadding?: string
  buttonOutlineColor?: string
  buttonShadow?: boolean
  buttonGradientColor?: string
  shape?: "rectangle" | "circle" | "line"

  //cta-button properties
  imageSrc?: string
  imageAlt?: string

  //elzonris-pi properties
  piHref?: string
  isiHref?: string
  piTitle?: string
  isiTitle?: string
  linkColor?: string
  statePricingHref?: string

  //footer-links properties
  separatorColor?: string
  links?: { text: string; href: string; title?: string; color?: string; fontSize?: string }[]
  logoA: { altTex: string; href: string; imgSrc: string }
  logoB: { altTex: string; href: string; imgSrc: string }
  jobCode?: string
  socialMediaLinks?: { altText: string; href: string; iconSrc: string }[]
  logo?: { altText?: string; href?: string; logoSrc?: string }
  address?: string

  //isi properties
  importantSafetyInformation?: {
    sections: {
      title: string
      items: {
        isBullet: boolean
        content: string
      }[]
    }[]
  }

  // bullet-list properties
  markerColor?: string
  discSize?: string
  listItems?: string[]
  listMarkerColors?: Record<string, string>
  spaceBetweenItems?: string

  // footer tokens properties
  footerTokens?: {
    regards?: string
    userPhoto?: string
    userName?: string
    userEmailAddress?: string
    userPhone?: string
    company?: string
  }

  footerText?: {
    reg?: string
    year?: string
    address?: string
    rights?: string
    jobcode?: string
  },

  // custom-text (Veeva token) properties
  customTextOptions?: string[]   // array of option strings that go inside {{customText[opt1|opt2|...]}}

  // elzonris references / abbreviations properties
  references?: string
  abbreviations?: string

  // tryvio-footer properties
  tryvioFooterLogoSrc?: string
  tryvioFooterLogoHref?: string
  tryvioFooterLogoAlt?: string
  tryvioFooterEmailLine?: string
  tryvioFooterSentByLine?: string
  tryvioFooterAddressLine?: string
  tryvioFooterPrivacyText?: string
  tryvioFooterPrivacyHref?: string
  tryvioFooterUnsubscribeText?: string
  tryvioFooterUnsubscribeHref?: string
  tryvioFooterLinkedinSrc?: string
  tryvioFooterLinkedinHref?: string
  tryvioFooterLinkedinAlt?: string
  tryvioFooterCopyrightText?: string
  tryvioFooterCopyrightHref?: string
  tryvioFooterJobCode?: string
  tryvioFooterIdorsiaLogoSrc?: string
  tryvioFooterIdorsiaLogoHref?: string
  tryvioFooterIdorsiaLogoAlt?: string

  // image+text block properties
  imageTextImageSrc?: string
  imageTextImageAlt?: string
  imageTextImageWidth?: number
  imageTextBullets?: boolean
  imageTextAdditionalItems?: string[]
  imageTextText1?: string
  imageTextSections?: OrserduImageTextSection[]
  imageTextImagePosition?: "left" | "right"
  imageTextGap?: number
  imageTextVerticalAlign?: "top" | "middle" | "bottom"

  // Orserdu highlight box properties
  boxText?: string
  boxBgColor?: string
  boxTextColor?: string
  boxFontSize?: string
  boxLineHeight?: string
  boxFontWeight?: string
  boxPadding?: string
  outerPadding?: string
  spacingAfterBox?: string
  geronPrescribingInformationUrl?: string
  geronMedicationGuideUrl?: string
  geronRyteloLogoHref?: string
  geronLogoHref?: string
  geronFooterCopyright?: string
  geronFooterJobCode?: string

  // orserdu-emerald-stats properties
  emeraldLeftIconSrc?: string
  emeraldLeftIconAlt?: string
  emeraldLeftHeading?: string
  emeraldLeftStat?: string
  emeraldLeftHR?: string
  emeraldRightStatNumber?: string
  emeraldRightStatLabel?: string
  emeraldRightDesc?: string
  emeraldRightStat?: string
  emeraldRightHR?: string
  isiHeading?: string
  isiHeadingColor?: string
  indicationHeading?: string
  indicationHeadingColor?: string
  isiBulletColor?: string
  warningsAndPrecautionsColor?: string
  adverseReactionsColor?: string
  drugInteractionsColor?: string
  specificPopulationsColor?: string
  isiHtml?: string
  bulletTextGap?: string
  spaceBetweenBullets?: string
  bulletItems?: Array<{
    boldText?: string;
    normalText?: string;
    paddingTop?: string;
    paddingBottom?: string;
    markerColor?: string;
  }>
  paragraphSpacingPx?: number

  // orserdu-report-links properties
  paddingBottom?: string
  linkItems?: Array<{
    prefixText?: string
    linkText?: string
    linkHref?: string
    linkColor?: string
    suffixText?: string
    bold?: boolean
    padding?: string
  }>
}

export interface OrserduImageTextSection {
  id: string
  label: string
  content: string
  color: string
  fontSize: number
  fontWeight: "normal" | "bold"
  marginTopPx: number
}
