import { DEFAULT_MARKER_GAP } from "@/lib/bullet-spacing"
import { DEFAULT_ISI_SELECT_GAP, ISI_SELECT_PADDING } from "@/lib/orserdu-isi-padding";
import { ORSERDU_HIGHLIGHT_PADDING } from "@/lib/email-padding";
import { DEFAULT_RESULTS, RESULT_COLORS, RESULT_TYPE } from "@/lib/elzonris-results";
import { DEFAULT_ELZONRIS_TABLE } from "@/lib/elzonris-table";
import { applyElzonrisIsiSpacing } from "@/lib/elzonris-isi-spacing";
import { DEFAULT_ORSERDU_REPORT_LINK_COLOR, ORSERDU_MEDWATCH_URL, ORSERDU_REPORT_PI_URL } from "@/lib/orserdu-report-links";
import { DEFAULT_DIVIDER_COLOR } from "@/lib/email-divider";
import { DEFAULT_CUSTOM_TEXT_COLOR, DEFAULT_CUSTOM_TEXT_LINE_HEIGHT, DEFAULT_CUSTOM_TEXT_FONT_SIZE } from "@/lib/email-text-style";
import { de } from "date-fns/locale";
import {
  ChartPie,
  Columns2,
  Table2,
  ImageIcon,
  Square,
  Minus,
  Type,
  Layout,
  LayoutIcon,
  RectangleHorizontal,
  PanelBottom,
  NotepadText,
  List,
  Wallpaper,
  SeparatorHorizontal,
  Code,
  AlignCenter,
} from "lucide-react";
import {
  GERON_ISI_HTML,
  GERON_MEDICATION_GUIDE_URL,
  GERON_PRESCRIBING_INFORMATION_URL,
} from "./geron-isi-html";
import {
  GERON_FOOTER_HTML,
  GERON_FOOTER_COPYRIGHT,
  GERON_FOOTER_JOB_CODE,
  GERON_LOGO_HREF,
  GERON_RYTELO_LOGO_HREF,
} from "./geron-footer-html";

export const componentTypes = [
  {
    type: "design-shape",
    label: "Shape",
    category: "basic",
    icon: Square,
    defaultProps: { shape: "rectangle", width: "140px", height: "60px", backgroundColor: "#006937", textAlign: "center" },
  },
  {
    type: "text",
    label: "Text",
    icon: Type,
    category : "basic",
    defaultProps: {
      content: "Your text here",
      fontSize: "14px",
      color: "#000000",
      textAlign: "left",
      fontWeight: "normal",
      lineHeight: "16px",
      fontFamily: "Arial, sans-serif",
      paragraphSpacingPx: 0,
      padding: "15px 20px 15px 20px",
    },
  },
  {
    type: "image",
    label: "Image",
    category : "basic",
    icon: ImageIcon,
    defaultProps: {
      src: "/placeholder.svg?height=200&width=400&text=Image",
      alt: "Image",
      width: "100%",
      height: "auto",
      padding: "0 20px 0 20px",
    },
  },
  {
    type: "section",
    label: "Section",
    category : "basic",
    icon: Layout,
    defaultProps: {
      children: [],
      backgroundColor: "#ffffff",
      padding: "0px 20px 0 20px",
      borderRadius: "0px",
      direction: "column",
      maxWidth: "100%",
    },
  },
  {
    type: "divider",
    label: "Divider",
    category : "basic",
    icon: Minus,
    defaultProps: {
      height: "1px",
      backgroundColor: DEFAULT_DIVIDER_COLOR,
      margin: "20px 0",
    },
  },
  {
    type: "cta-button",
    label: "CTA Button",
    category : "basic",
    icon: RectangleHorizontal,
    defaultProps: {
      href: "#",
      imageSrc: "/cta-placeholder.png",
      imageAlt: "CTA Image",
      width: "100%",
      height: "auto",
      maxWidth: "600px",
      padding: "20px",
    },
  },
  {
    type: "footer-links",
    label: "Footer Links",
    category : "custom",
    icon: PanelBottom,
    defaultProps: {
      links: [
        { text: "Privacy and Terms of Use ", href: "https://stemline.com/privacy-policy" },
        { text: "CCPA Policy", href: "https://stemline.com/ccpa-policy" },
        { text: "Cookies Policy", href: "https://stemline.com/cookie-policy" },
        { text: "Unsubscribe", href: "#" },
      ],
    },
    textAlign: "left",
    fontSize: "14px",
    color: "#0563C1",
  },

  {
    type: "isi",
    label: "ISI Block",
    category : "custom",
    icon: NotepadText,
    defaultProps: {
      isiHeadingColor: "#006937",
      indicationHeadingColor: "#006937",
      isiBulletColor: "#69d6b5",
      padding: "0 10px 10px 10px",
      importantSafetyInformation: {
        sections: [
          {
            title: "Warnings and Precautions",
            items: [
              {
                isBullet: true,
                content:
                  `<b>Dyslipidemia:</b> Hypercholesterolemia and hypertriglyceridemia occurred in patients taking ORSERDU at an incidence of 30% and 27%, respectively. The incidence of Grade 3 and 4 hypercholesterolemia and hypertriglyceridemia were 0.9% and 2.2%, respectively. Monitor lipid profile prior to starting and periodically while taking ORSERDU.`,
              },
              {
                isBullet: true,
                content:
                  `<b>Embryo-Fetal Toxicity:</b> Based on findings in animals and its mechanism of action, ORSERDU can cause fetal harm when administered to a pregnant woman. Advise pregnant women and females of reproductive potential of the potential risk to a fetus. Advise females of reproductive potential to use effective contraception during treatment with ORSERDU and for 1 week after the last dose. Advise male patients with female partners of reproductive potential to use effective contraception during treatment with ORSERDU and for 1 week after the last dose.`,
              },
            ],
          },
          {
            title: "Adverse Reactions",
            items: [
              {
                isBullet: true,
                content:
                  `<b>Serious adverse reactions</b> occurred in 12% of patients who received ORSERDU. Serious adverse reactions in >1% of patients who received ORSERDU were musculoskeletal pain (1.7%) and nausea (1.3%). Fatal adverse reactions occurred in 1.7% of patients who received ORSERDU, including cardiac arrest, septic shock, diverticulitis, and unknown cause (one patient each).`,
              },
              {
                isBullet: true,
                content:
                  `<b>The most common adverse reactions</b> (≥10%), including laboratory abnormalities, of ORSERDU were musculoskeletal pain (41%), nausea (35%), increased cholesterol (30%), increased AST (29%), increased triglycerides (27%), fatigue (26%), decreased hemoglobin (26%), vomiting (19%), increased ALT (17%), decreased sodium (16%), increased creatinine (16%), decreased appetite (15%), diarrhea (13%), headache (12%), constipation (12%), abdominal pain (11%), hot flush (11%), and dyspepsia (10%).`,
              },
            ],
          },
          {
            title: "Drug Interactions",
            items: [
              {
                isBullet: true,
                 
                content:
                  `<b>Concomitant use with CYP3A4 inducers and/or inhibitors:</b> Avoid concomitant use of strong or moderate CYP3A4 inhibitors with ORSERDU. Avoid concomitant use of strong or moderate CYP3A4 inducers with ORSERDU.`,
              },
            ],
          },
          {
            title: "Use in Specific Populations",
            items: [
              {
                isBullet: true,
                content:
                  `<b>Lactation:</b> Advise lactating women to not breastfeed during treatment with ORSERDU and for 1 week after the last dose.`,
              },
              {
                isBullet: true,
                content:
                  `<b>Hepatic Impairment:</b> Avoid use of ORSERDU in patients with severe hepatic impairment (Child-Pugh C). Reduce the dose of ORSERDU in patients with moderate hepatic impairment (Child-Pugh B).`,
              },
              
            ],
          },
          {
            title: null,
            items: [
              {
                isBullet: false,
                content:
                  "The safety and effectiveness of ORSERDU in pediatric patients have not been established.",
              },
              {
                isBullet: false,
                content:
                  "ORSERDU is available as 345 mg tablets and 86 mg tablets.",
              },
              {
                isBullet: false,
                content:
                  `<b style="color:#006937;display:block;font-size:16px;margin-bottom:5px;">INDICATION</b>ORSERDU (elacestrant) is indicated for the treatment of postmenopausal women or adult men with estrogen receptor (ER)-positive, human epidermal growth factor receptor 2 (HER2)-negative, <i>ESR1</i>-mutated advanced or metastatic breast cancer as detected by an FDA-authorized test, with disease progression following at least one line of endocrine therapy.`,
              },
            ],
          },
        ],
      }
    }
   
  },
    {
    type: "orserdu-isi-animated",
    label: "ISI Animated (Orserdu)",
    category: "custom",
    icon: NotepadText,
    defaultProps: {
      // ── Intro banner (green, slides in from left) ─────────────────────
      bannerBgColor: "#006937",
      isiHeading: "IMPORTANT SAFETY INFORMATION",
      isiHeadingColor: "#006937",
      indicationHeading: "INDICATION",
      indicationHeadingColor: "#006937",
      isiBulletColor: "#69d6b5",
      indicationImgSrc: "/orserdu-logo.png",
      indicationImgAlt: "ORSERDU® (elacestrant) indication",
      indicationImgWidth: 135,
      // ── Doctor image (slides in from left, stays static) ──────────────
      doctorImgSrc: "/dr-iyengar.png",
      doctorImgAlt: "Dr. Iyengar",
      doctorImgWidth: 160,
      // ── Animation durations (ms) ──────────────────────────────────────
      bannerSlideDuration: 600,
      doctorSlideDuration: 700,
      copyFadeDuration: 800,
      copyFadeDelay: 500,
      // ── Background ────────────────────────────────────────────────────
      backgroundColor: "#ffffff",
      padding: "0 10px 10px 10px",
    },
  },
{
  type: "bullet-list",
  label: "Bullet Point",
  category : "basic",
  icon: List,
  defaultProps: {
    listItems: ["List Item"],
    fontSize: "12px",
    color: "#000000",
    fontFamily: "Arial, sans-serif",
    lineHeight: "18px",
    markerType: "bullet",
    markerColor: "#000000",
    discSize: "16px",
    bulletTextGap: String(DEFAULT_MARKER_GAP),
    spaceBetweenItems: "5px",
    backgroundColor: "#ffffff",
    margin: "0px 0px 0px 0px",
    fontWeight: "normal",
    textAlign: "left",
  },
},
{
  type: "email-footer",
  label: "Orserdu Footer 5 Links",
  category: "custom",
  icon: PanelBottom,
  defaultProps: {
    links: [
      { text: "Privacy and Terms of Use", href: "https://stemline.com/privacy-policy" },
      { text: "CCPA Policy", href: "https://stemline.com/ccpa-policy" },
      { text: "Cookie Policy", href: "https://stemline.com/cookie-policy" },
      { text: "Unsubscribe", href: "#" },
      { text: "Email Preferences", href: "#", color: "#ff66cc" },
    ],
    fontSize: "12px",
    color: "#0563C1",
    backgroundColor: "#ffffff",
    padding: "10px 20px",
  },
},
{
  type: "header-image",
  label: "Header Image",
  category : "basic",
  icon : Wallpaper,
  defaultProps: {
    src: "/header-placeholder.png",
    imageAlt: "Header Image",
    width: "100%",
    height: "auto",
    maxWidth: "600px",
  }
},
{
  type: "chevron-divider",
  label: "Chevron Divider",
  category : "elzonris",
  icon : Wallpaper,
  defaultProps: {
    src: "/chevron.png",
    imageAlt: "divider Image",
    width: "100%",
    height: "auto",
    maxWidth: "600px",
  }
},
{
  type: "custom-text",
  label: "Custom Text (Token)",
  category: "basic",
  icon: NotepadText,
  defaultProps: {
    customTextOptions: [
      "I'm glad we could follow up on our last conversation.",
      "I have the information that you requested during our previous discussion.",
      "I am reaching out to share some information you may find helpful.",
    ],
    fontSize: DEFAULT_CUSTOM_TEXT_FONT_SIZE,
    color: DEFAULT_CUSTOM_TEXT_COLOR,
    textAlign: "left",
    fontWeight: "normal",
    lineHeight: DEFAULT_CUSTOM_TEXT_LINE_HEIGHT,
    fontFamily: "Arial, sans-serif",
    padding: "0 20px 10px 20px",
    backgroundColor: "#ffffff",
  },
},
{
  type: "Salutation",
  label: "Salutation",
  category : "custom",
  icon : NotepadText,
  defaultProps: {
      content: "Dear {{customText[Dr.|Mr.|Mrs.|Ms.|Mx.]}} {{accFname}} {{accLname}},",
      fontSize: "12px",
      color: "#000000",
      textAlign: "left",
      fontWeight: "normal",
      padding: "15px 20px 15px 20px",
  },
  
},
{
  type: "footer-tokens",
  label: "Footer-Tokens",
  category : "custom",
  icon : NotepadText,
  defaultProps: {
      footerTokens: {
        regards : "{{customText[Regards,|Sincerely,|Thank you,|Best,]}}",
        userPhoto : "{{userPhoto}}",
        company : "An ORSERDU<sup>®</sup> Representative",
        userName : "{{userName}}",
        userEmailAddress : "{{userEmailAddress}}",
        userPhone : "{{User.Phone}}"
      },
      fontSize: "12px",
      color: "#000000",
      textAlign: "left",
      fontWeight: "normal",
      padding: "0 0 5px 20px",
  },
  
},
{
  type: "orsedu-footer",
  label: "Orsedu-Footer",
  category : "custom",
  icon : NotepadText,
  defaultProps: {
      footerText: {
        reg : "ORSERDU is a registered trademark of the Menarini Group.",
        year : "© 2026 Stemline Therapeutics, Inc., a Menarini Group Company.",
        address : "750​ Lex​ington​ Ave​nue,​ 4​th​ Floor,​ New​ York,​ NY​ 10022.",
        rights : "All rights reserved.",
        jobcode : "0X/2X MAT-US-ELA-00XXX",
      },
      fontSize: "12px",
      color: "#000000",
      textAlign: "left",
      fontWeight: "normal",
      src: "/menarini-stemline-logos.png",
      alt: "Menarini group logo and Stemline Logo",
      width: "250px",
      height: "auto",
  },
  
},

{
  type: "orserdu-emerald-stats",
  label: "EMERALD Stats",
  category: "custom",
  icon: NotepadText,
  defaultProps: {
    emeraldLeftIconSrc: "/2Xmpfs.png",
    emeraldLeftIconAlt: "Primary endpoint: mPFS results for ORSERDU (elacestrant) vs. fulvestrant or AI",
    emeraldLeftHeading: "Primary endpoint in EMERALD",
    emeraldLeftStat: `<b style="color:#006937;font-size:18px;">3.8 months</b>&nbsp;(95% CI: 2.2-7.3) for ORSERDU (n=115) vs. <b>1.9 months</b>&nbsp;(95% CI: 1.9-2.1) for fulvestrant or AI* (n=113).`,
    emeraldLeftHR: `HR=0.55 (95% CI: 0.39-0.77); <i>P</i>=0.0005<sup>1</sup>`,
    emeraldRightStatNumber: "8.6",
    emeraldRightStatLabel: "months\nmPFS",
    emeraldRightDesc: "Exploratory post hoc analysis: Patients with prior ET + CDK4/6i for ≥12 months",
    emeraldRightStat: "8.6 months (95% CI: 4.1-10.8) for ORSERDU (n=78) vs. 1.9 months (95% CI: 1.9-3.7) for fulvestrant or AI (n=81).",
    emeraldRightHR: `HR=0.41 (95% CI: 0.26-0.63)<sup>2</sup>`,
    padding: "0 20px 10px 20px",
  },
},
{
  type: "orserdu-image-text-block",
  label: "image+text block",
  category: "custom",
  icon: NotepadText,
  defaultProps: {
    imageTextBullets: true,
    fontSize: "14px",
    lineHeight: "16px",
    markerColor: "#002E6D",
    imageTextImageSrc: "/MOAofORSERDU.png",
    imageTextImageAlt: "ORSERDU image",
    imageTextImageWidth: 167,
    imageTextImagePosition: "left",
    imageTextGap: 16,
    imageTextText1: "<i>ESR1</i> mutations alter the binding pocket, leading to constitutively active estrogen receptors<sup>7</sup>",
    textAlign: "left",
    imageTextVerticalAlign: "top",
    padding: "0 20px 10px 20px",
  },
},
  {
    type: "orserdu-abbreviations",
    label: "Abbreviations",
    category: "custom",
    icon: NotepadText,
    defaultProps: {
      abbreviations: "<b>Abbreviations:</b> aBC, advanced breast cancer; AI, aromatase inhibitor; ALT, alanine aminotransferase; AST, aspartate aminotransferase; BIRC, blinded imaging review committee; CDK4/6i, cyclin-dependent kinase 4/6 inhibitor; CI, confidence interval; ER+, estrogen receptor-positive; <i>ESR1</i>, estrogen receptor 1; <i>ESR1</i>m, estrogen receptor 1 mutation; ET, endocrine therapy; HER2-, human epidermal growth factor receptor 2-negative; HR, hazard ratio; mBC, metastatic breast cancer; mPFS, median progression-free survival; PFS, progression-free survival; <i>PIK3CA</i>, phosphatidylinositol-4,5-bisphosphate 3-kinase catalytic subunit alpha; SERDs, selective estrogen receptor degraders.",
      padding: "0 20px 10px 20px",
      fontSize: "10px",
      color: "#000000",
      fontWeight: "normal",
      lineHeight: "12px",
    },
  },
  {
    type: "orserdu-references",
    label: "References",
    category: "custom",
    icon: NotepadText,
    defaultProps: {
      references: "<b>References:</b> 1. <b>ORSERDU</b> [prescribing information]. New York, NY: Stemline Therapeutics, Inc., a Menarini Group Company, 2023. <b>2.</b> Lloyd MR, Weipert CM, Ali A, et al. Clinical and genomic factors associated with elacestrant outcomes in <i>ESR1</i>-mutant metastatic breast cancer. <i>Clin Cancer Res</i>. 2026;32:169-178. <b>3.</b> Rugo HS, Kaklamani V, McArthur H, et al. Real-world outcomes of elacestrant in ER+, HER2-, <i>ESR1</i>-mutant metastatic breast cancer. <i>Clin Cancer Res</i>. 2026;32:179-187. <b>4.</b> Bardia A, Cortés J, Bidard FC, et al. Elacestrant in ER+, HER2- metastatic breast cancer with <i>ESR1</i>-mutated tumors: subgroup analyses from the phase III EMERALD trial by prior duration of endocrine therapy plus CDK4/6 inhibitor and in clinical subgroups. <i>Clin Cancer Res</i>. 2024;30(19):4299-4309.",
      padding: "0 20px 10px 20px",
      fontSize: "10px",
      color: "#000000",
      fontWeight: "normal",
      lineHeight: "12px",
    },
  },
  {
    type: "orserdu-view-in-browser",
    label: "View in Browser",
    category: "custom",
    icon: AlignCenter,
    defaultProps: {
      href: "#",
      color: "#2360d9",
      fontSize: "12px",
      lineHeight: "16px",
      textAlign: "center",
      padding: "10px 20px",
      backgroundColor: "transparent",
    },
  },
  {
    type: "orserdu-highlight-box",
    label: "Highlight Box",
    category: "custom",
    icon: NotepadText,
    defaultProps: {
      boxText: "Connect virtually with an expert for a 30-minute, one-on-one presentation designed to help you explore the clinical data and real-world evidence for ORSERDU, with dedicated time to ask questions and discuss topics relevant to your practice.",
      boxBgColor: "#FFD500",
      boxTextColor: "#002E6D",
      boxFontSize: "14px",
      boxLineHeight: "18px",
      boxFontWeight: "700",
      boxPadding: "16px 18px",
      padding: ORSERDU_HIGHLIGHT_PADDING,
      spacingAfterBox: "20",
    },
  },
  {
    type: "elzonris-results",
    label: "Donuts",
    category: "elzonris",
    icon: ChartPie,
    defaultProps: {
      results: DEFAULT_RESULTS,
      ...RESULT_COLORS,
      padding: "12px 20px 12px 20px",
      ...RESULT_TYPE,
    },
  },
  {
    type: "elzonris-comparison",
    label: "Donuts + Text",
    category: "elzonris",
    icon: Columns2,
    defaultProps: {
      ...RESULT_COLORS,
      color: "#646464", resultHeadingColor: "#646464", resultBulletColor: "#fb0202", resultLineColor: "#c8c8c8",
      padding: "0 25px 0 20px",
      fontSize: "9px", lineHeight: "12px", resultHeadingSize: "10px", resultHeadingHeight: "12px",
      results: [
        {
          src: "/elzonris-rate-16.png", alt: "16 percent", imageWidth: 58, richText: true,
          title: "CR/CRc&nbsp;rate*",
          bullets: ["Median duration of CR/CRc:<br>3.6 months (range, 3.0 to 13.9+ months)", "Primary endpoint"],
        },
        {
          src: "/elzonris-rate-58.png", alt: "58 percent", imageWidth: 58, richText: true,
          title: "ORR",
          bullets: ["Median time to response: 29 days", "Median duration of response:<br>2.9 months (range, 0.7 to 13.9+ months)", "Secondary endpoint"],
        },
      ],
    },
  },
  {
    type: "elzonris-table",
    label: "Table",
    category: "elzonris",
    icon: Table2,
    defaultProps: {
      elzonrisTable: DEFAULT_ELZONRIS_TABLE,
      padding: "10px 20px 15px 20px",
      fontSize: "12px",
      lineHeight: "12px",
    },
  },
  {
    type: "elzonris-highlight-box",
    label: "Highlight Box",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      boxText: "",
      boxBgColor: "#009877",
      boxTextColor: "#000000",
      boxFontSize: "12px",
      boxLineHeight: "14px",
      boxFontWeight: "700",
      boxPadding: "16px 18px",
      padding: "0 20px 10px 20px",
      spacingAfterBox: "0",
    },
  },
  {
    type: "geron-highlight-box",
    label: "Highlight Box",
    category: "geron",
    icon: NotepadText,
    defaultProps: {
      boxText: "",
      boxBgColor: "#FFD500",
      boxTextColor: "#002E6D",
      boxFontSize: "14px",
      boxLineHeight: "18px",
      boxFontWeight: "700",
      boxPadding: "16px 18px",
      padding: "0 20px 10px 20px",
      spacingAfterBox: "20",
    },
  },
  {
    type: "geron-isi",
    label: "Geron ISI",
    category: "geron",
    icon: NotepadText,
    defaultProps: {
      html: GERON_ISI_HTML,
      padding: "0 0 10px 0",
      geronPrescribingInformationUrl: GERON_PRESCRIBING_INFORMATION_URL,
      geronMedicationGuideUrl: GERON_MEDICATION_GUIDE_URL,
    },
  },
  {
    type: "geron-abbreviations",
    label: "Abbreviations",
    category: "geron",
    icon: NotepadText,
    defaultProps: {
      abbreviations: "<b>Abbreviations:</b> aBC, advanced breast cancer; AI, aromatase inhibitor; ALT, alanine aminotransferase; AST, aspartate aminotransferase; BIRC, blinded imaging review committee; CDK4/6i, cyclin-dependent kinase 4/6 inhibitor; CI, confidence interval; ER+, estrogen receptor-positive; <i>ESR1</i>, estrogen receptor 1; <i>ESR1</i>m, estrogen receptor 1 mutation; ET, endocrine therapy; HER2-, human epidermal growth factor receptor 2-negative; HR, hazard ratio; mBC, metastatic breast cancer; mPFS, median progression-free survival; PFS, progression-free survival; <i>PIK3CA</i>, phosphatidylinositol-4,5-bisphosphate 3-kinase catalytic subunit alpha; SERDs, selective estrogen receptor degraders.",
      padding: "0 20px 10px 20px",
      fontSize: "10px",
      color: "#000000",
      fontWeight: "normal",
      lineHeight: "12px",
    },
  },
  {
    type: "geron-references",
    label: "References",
    category: "geron",
    icon: NotepadText,
    defaultProps: {
      references: "<b>References:</b> 1. <b>ORSERDU</b> [prescribing information]. New York, NY: Stemline Therapeutics, Inc., a Menarini Group Company, 2023. <b>2.</b> Lloyd MR, Weipert CM, Ali A, et al. Clinical and genomic factors associated with elacestrant outcomes in <i>ESR1</i>-mutant metastatic breast cancer. <i>Clin Cancer Res</i>. 2026;32:169-178. <b>3.</b> Rugo HS, Kaklamani V, McArthur H, et al. Real-world outcomes of elacestrant in ER+, HER2-, <i>ESR1</i>-mutant metastatic breast cancer. <i>Clin Cancer Res</i>. 2026;32:179-187. <b>4.</b> Bardia A, Cortés J, Bidard FC, et al. Elacestrant in ER+, HER2- metastatic breast cancer with <i>ESR1</i>-mutated tumors: subgroup analyses from the phase III EMERALD trial by prior duration of endocrine therapy plus CDK4/6 inhibitor and in clinical subgroups. <i>Clin Cancer Res</i>. 2024;30(19):4299-4309.",
      padding: "0 20px 10px 20px",
      fontSize: "10px",
      color: "#000000",
      fontWeight: "normal",
      lineHeight: "12px",
    },
  },
  {
    type: "geron-footer",
    label: "Geron Footer",
    category: "geron",
    icon: PanelBottom,
    defaultProps: {
      html: GERON_FOOTER_HTML,
      geronRyteloLogoHref: GERON_RYTELO_LOGO_HREF,
      geronLogoHref: GERON_LOGO_HREF,
      geronFooterCopyright: GERON_FOOTER_COPYRIGHT,
      geronFooterJobCode: GERON_FOOTER_JOB_CODE,
    },
  },
  {
    type: "orserdu-report-links",
    label: "Orserdu Report Links",
    category: "custom",
    icon: NotepadText,
    defaultProps: {
      linkItems: [
        {
          prefixText: "To report SUSPECTED ADVERSE REACTIONS, contact Stemline Therapeutics, Inc. at 1-877-332-7961 or FDA at 1-800-FDA-1088 or ",
          linkText: "www.fda.gov/medwatch",
          linkHref: ORSERDU_MEDWATCH_URL,
          linkColor: DEFAULT_ORSERDU_REPORT_LINK_COLOR,
          suffixText: ".",
          bold: true,
        },
        {
          prefixText: "Please click ",
          linkText: "here",
          linkHref: ORSERDU_REPORT_PI_URL,
          linkColor: DEFAULT_ORSERDU_REPORT_LINK_COLOR,
          suffixText: " to see full Prescribing Information.",
          bold: true,
        },
        {
          prefixText: "For State pricing disclosures for ORSERDU<sup>\u00ae</sup>, please click ",
          linkText: "HERE",
          linkHref: "https://stemline.com/state-disclosures/",
          linkColor: DEFAULT_ORSERDU_REPORT_LINK_COLOR,
          suffixText: ". ",
          bold: false,
        },
      ],
      fontSize: "14px",
      color: "#000000",
      lineHeight: "16px",
      fontFamily: "Arial, sans-serif",
      paddingBottom: "0",
    },
  },


  {
    type: "elzonris-prescribing-info",
    label: "Prescribing Info",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      piHref: "https://rxmenarinistemline.com/ELZONRIS_US_Full_Prescribing_Information.pdf",
      isiHref: "https://www.elzonris.com/hcp/?utm_source=emailer&utm_medium=email&utm_campaign=branded_hcp_consideration_general_na_07.30.2026_national&utm_content=Elzonris_HCP_Thank_you_email_MAT-US-TAG-00149_&utm_term=%%subscriberid%%#isi",
      fontSize: "12px",
      lineHeight: "14px",
      padding: "0 30px 0 30px",
      color: "#000000",
      linkColor: "#009877",
    },
  },
  {
    type: "elzonris-pi",
    label: "Elzonris PI",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      piHref: "http://pi.elzonris.com/",
      isiHref: "https://www.elzonris.com/hcp/#isi",
      fontSize: "12px",
      lineHeight: "14px",
      color: "#000000",
      linkColor: "#009877",

    },
  },
  {
    type: "elzonris-brand-logo",
    label: "Brand Logo",
    category: "elzonris",
    icon: ImageIcon,
    defaultProps: {
      logoA: {
        altText: "Menarini Group Logo and Stemline Logo",
        href: "#",
        imgSrc: "/footer-logo-a.png",
      },
      logoB: {
        altText: "ELZONRIS Logo",
        href: "#",
        imgSrc: "/footer-logo-b.png",
      },
    },
  },
  {
    type: "elzonris-footer-5-links",
    label: "5 Link Footer",
    category: "elzonris",
    icon: PanelBottom,
    defaultProps: {
      links: [
        { text: "Privacy and Terms of Use", href: "https://stemline.com/privacy-policy" },
        { text: "CCPA Policy", href: "https://stemline.com/ccpa-policy" },
        { text: "Cookie Policy", href: "https://stemline.com/cookie-policy" },
        { text: "Unsubscribe", href: "#" },
        { text: "Email Preferences", href: "#", color: "#FF66CC" },
      ],
      fontSize: "12px",
      color: "#009877",
      backgroundColor: "#ffffff",
      padding: "10px 20px",
    },
  },
  {
    type: "footer-link-3",
    label: "Elzonris Footer 3 Links",
    category: "elzonris",
    icon: PanelBottom,
    defaultProps: {
      links: [
        { text: "Privacy and Terms of Use", href: "#" },
        { text: "CCPA Policy", href: "#" },
        { text: "Cookies Policy", href: "#" },
      ],
      textAlign: "left",
      fontSize: "12px",
      color: "#009877",
    },
  },
   {
    type: "elzonris-divider",
    label: "Elzonris Divider",
    category : "elzonris",
    icon : SeparatorHorizontal,
    defaultProps: {
      src: "/footer-line.png",
      alt: "footer-line",
      href: "https://elzonris.com/HCP/",
    },
  },
  {
    type: "elzonris-view-in-browser",
    label: "View in Browser",
    category: "elzonris",
    icon: AlignCenter,
    defaultProps: {
      href: "#",
      color: "#2360d9",
      fontSize: "12px",
      lineHeight: "16px",
      textAlign: "center",
      padding: "10px 20px",
      backgroundColor: "transparent",
    },
  },
  {
    type: "elzonris-isi",
    label: "Elzonris ISI",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      html: applyElzonrisIsiSpacing(` <table width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
            <tbody>
                <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#009877;font-family:Arial,sans-serif;font-weight:600;font-size:14px;line-height:18px;">
                        INDICATION</td>
                </tr>
                <tr>
                    <td>
                        <table width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody>
                                <tr>
                                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                </tr>
                                <tr>
                                    <td align="left" valign="top" width="2%"
                                        style="font-size:12px;line-height:16px;color:#4d4d4f;">•</td>
                                    <td width="5" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                    <td align="left" valign="middle"
                                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                                        ELZONRIS is a CD123-directed cytotoxin indicated for the treatment of blastic
                                        plasmacytoid dendritic cell neoplasm (BPDCN) in adults and in pediatric patients 2 years
                                        and older</td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
                <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#009877;font-family:Arial,sans-serif;font-weight:600;font-size:14px;line-height:18px;">
                        IMPORTANT SAFETY INFORMATION</td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#000000;font-family:Arial,sans-serif;font-weight:400;font-size:14px;line-height:18px;">
                        <strong>Boxed WARNING: CAPILLARY LEAK SYNDROME</strong></td>
                </tr>
                <tr>
                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;</td>
                </tr>
                <tr>
                    <td>
                        <table width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody>
                                <tr>
                                    <td align="left" valign="top" width="2%"
                                        style="font-size:12px;line-height:16px;color:#000000;">•</td>
                                    <td width="5" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                    <td align="left" valign="middle"
                                        style="color:#000000;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                                        <strong>Capillary Leak Syndrome (CLS), which may be life-threatening or fatal, can occur
                                            in patients receiving ELZONRIS. Monitor for signs and symptoms of CLS and take
                                            actions as recommended.</strong></td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
                <tr>
                    <td width="100%" height="10" style="font-size:0px;line-height:10px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#009877;font-family:Arial,sans-serif;font-weight:600;font-size:14px;line-height:16px;">
                        WARNINGS AND PRECAUTIONS</td>
                </tr>
                <tr>
                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#646464;font-family:Arial,sans-serif;font-weight:600;font-size:14px;line-height:18px;">
                        Capillary Leak Syndrome</td>
                </tr>
                <tr>
                    <td>
                        <table width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody>
                                <tr>
                                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                </tr>
                                <tr>
                                    <td align="left" valign="top" width="2%"
                                        style="font-size:12px;line-height:16px;color:#4d4d4f;">•</td>
                                    <td width="5" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                    <td align="left" valign="middle"
                                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                                        Capillary leak syndrome (CLS), including life-threatening and fatal cases, has been
                                        reported among patients treated with ELZONRIS. In patients receiving ELZONRIS in
                                        clinical trials, the overall incidence of CLS was 53% (65/122), including Grade 1 or 2
                                        in 43% (52/122) of patients, Grade 3 in 7% (8/122) of patients, Grade 4 in 1% (1/122) of
                                        patients, and four fatalities (3%). The median time to onset was 4 days (range-1 to 46
                                        days), and all but 5 patients experienced an event in Cycle 1.</td>
                                </tr>
                                <tr>
                                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                </tr>
                                <tr>
                                    <td align="left" valign="top" width="2%"
                                        style="font-size:12px;line-height:16px;color:#4d4d4f;">•</td>
                                    <td width="5" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                    <td align="left" valign="middle"
                                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                                        Before initiating therapy with ELZONRIS, ensure that the patient has adequate cardiac
                                        function and serum albumin is greater than or equal to 3.2 g/dL. During treatment with
                                        ELZONRIS, monitor serum albumin levels prior to the initiation of each dose of ELZONRIS
                                        and as indicated clinically thereafter, and assess patients for other signs or symptoms
                                        of CLS, including weight gain, new onset or worsening edema, including pulmonary edema,
                                        hypotension or hemodynamic instability.</td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
                <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#646464;font-family:Arial,sans-serif;font-weight:600;font-size:14px;line-height:18px;">
                        Hypersensitivity Reactions</td>
                </tr>
                <tr>
                    <td>
                        <table width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody>
                                <tr>
                                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                </tr>
                                <tr>
                                    <td align="left" valign="top" width="2%"
                                        style="font-size:12px;line-height:16px;color:#4d4d4f;">•</td>
                                    <td width="5" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                    <td align="left" valign="middle"
                                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                                        ELZONRIS can cause severe hypersensitivity reactions. In patients receiving ELZONRIS in
                                        clinical trials, hypersensitivity reactions were reported in 43% (53/122) of patients
                                        treated with ELZONRIS and were Grade ≥ 3 in 7% (9/122). Manifestations of
                                        hypersensitivity reported in ≥ 5% of patients include rash, pruritus, and stomatitis.
                                        Monitor patients for hypersensitivity reactions during treatment with ELZONRIS.
                                        Interrupt ELZONRIS infusion and provide supportive care as needed if a hypersensitivity
                                        reaction should occur.</td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
                <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#646464;font-family:Arial,sans-serif;font-weight:600;font-size:14px;line-height:18px;">
                        Hepatotoxicity</td>
                </tr>
                <tr>
                    <td>
                        <table width="100%" align="center" border="0" cellspacing="0" cellpadding="0">
                            <tbody>
                                <tr>
                                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                </tr>
                                <tr>
                                    <td align="left" valign="top" width="2%"
                                        style="font-size:12px;line-height:16px;color:#4d4d4f;">•</td>
                                    <td width="5" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                    <td align="left" valign="middle"
                                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                                        Treatment with ELZONRIS was associated with elevations in liver enzymes. In patients
                                        receiving ELZONRIS in clinical trials, elevations in ALT occurred in 79% (96/122) and
                                        elevations in AST occurred in 76% (93/122). Grade 3 ALT elevations were reported in 26%
                                        (32/122) of patients. Grade 3 AST elevations were reported in 30% (36/122) and Grade 4
                                        AST elevations were reported in 3% (4/122) of patients. Elevated liver enzymes occurred
                                        in the majority of patients in Cycle 1 and were reversible following dose interruption.
                                    </td>
                                </tr>
                                <tr>
                                    <td height="5" style="font-size:0px;line-height:5px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                </tr>
                                <tr>
                                    <td align="left" valign="top" width="2%"
                                        style="font-size:12px;line-height:16px;color:#4d4d4f;">•</td>
                                    <td width="5" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;
                                    </td>
                                    <td align="left" valign="middle"
                                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                                        Monitor alanine aminotransferase (ALT) and aspartate aminotransferase (AST) prior to
                                        each infusion with ELZONRIS. Withhold ELZONRIS temporarily if the transaminases rise to
                                        greater than 5 times the upper limit of normal and resume treatment upon normalization
                                        or when resolved.</td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
                <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#009877;font-family:Arial,sans-serif;font-weight:600;font-size:14px;line-height:18px;">
                        ADVERSE REACTIONS:</td>
                </tr>
                <tr>
                    <td height="1" style="font-size:0px;line-height:1px;mso-line-height-rule:exactly;">&nbsp;</td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">Most
                        common adverse reactions (incidence ≥ 30%) are capillary leak syndrome, nausea, fatigue, pyrexia,
                        peripheral edema, and weight increase. Most common laboratory abnormalities (incidence ≥ 50%) are
                        decreases in albumin, platelets, hemoglobin, calcium, and sodium, and increases in glucose, ALT and AST.
                    </td>
                </tr>
                <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">
                        <strong>Please see Full <a
                                href="http://pi.elzonris.com/"
                                target="_blank" style="text-decoration:underline;color:#009877;line-height:18px;">Prescribing
                                Information</a>, including Boxed WARNING.</strong></td>
                </tr>
                <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                    <td align="left" valign="middle"
                        style="color:#646464;font-family:Arial,sans-serif;font-weight:400;font-size:12px;line-height:14px;">To
                        report SUSPECTED ADVERSE REACTIONS, contact Stemline Therapeutics, Inc. <br>at <span
                            style="color:#646464">1-877-332-7961</span> or contact the FDA at <span
                            style="color:#646464">1-800-FDA-1088</span> or <a
                            href="https://www.fda.gov/medwatch"
                            target="_blank"
                            style="text-decoration:underline;color:#009877;line-height:18px;">www.fda.gov/medwatch</a>.</td>
                </tr>
                 <tr>
                    <td width="100%" height="15" style="font-size:0px;line-height:15px;mso-line-height-rule:exactly;">&nbsp;
                    </td>
                </tr>
                <tr>
                            <td align="left" valign="middle"
                                style="color:#646464;font-family:arial;font-weight:400;font-size:12px;line-height:16px;word-wrap:nowrap">
                                For State pricing disclosures for ELZONRIS<sup>®</sup>&nbsp;(tagraxofusp-erzs), please
                                click&nbsp;<a title="state disclosure click here"
                                    href="https://stemline.com/state-disclosures"
                                    target="_blank"
                                    style="text-decoration:underline;color:#009877;line-height:16px">HERE</a>. </td>
                  </tr>
              
            </tbody>
        </table>`),
    },
  },
  {
    type: "elzonris-trademark-info",
    label: "treadMarkInfo",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      content: [
        "<div>ELZONRIS is a registered trademark of Stemline Therapeutics, Inc.</div>",
        "<div>© 2026 Stemline Therapeutics, Inc., a Menarini Group Company.</div>",
        "<div>750&#8203;&nbsp;Lex&#8203;ington&#8203;&nbsp;Ave&#8203;nue,&#8203;&nbsp;4&#8203;th&#8203;&nbsp;Floor,&#8203;&nbsp;New&#8203;&nbsp;York,&#8203;&nbsp;NY&#8203;&nbsp;10022</div>",
        '<div style="line-height:12px">All rights reserved. 11/26 MAT-US-TAG-00012-v4</div>',
      ].join(""),
      fontFamily: "Arial, sans-serif",
      fontSize: "10px",
      lineHeight: "13px",
      fontWeight: "normal",
      color: "#646464",
      padding: "0 20px",
    },
  },
  {
    type: "image-with-link",
    label: "Image with Link",
    category : "basic",
    icon: ImageIcon,
    defaultProps: {
      src: "/placeholder.svg?height=200&width=400&text=Image",
      alt: "Image",
      width: "100%",
      href : "#", 
      height: "auto",
    },
  },

  {
    type: "ferring-footer",
    label: "Ferring Footer",
    category : "ferring",
    icon : PanelBottom,
    defaultProps: {
      links: [
        { text: "Privacy and Terms of Use ", href: "#" },
        { text: "CCPA Policy", href: "#" },
        { text: "Cookies Policy", href: "#" },
        { text: "Unsubscribe", href: "#" },
      ],
      logo : {
        altText : "Ferring Logo",
        href : '#',
        logoSrc : "https://firebasestorage.googleapis.com/v0/b/med-email-builder.firebasestorage.app/o/component-images%2Fferring_logo.png?alt=media&token=a9e00791-4a65-4356-aa6d-2c601d26118b"
      },
      socialMediaLinks : [
        { iconSrc: "https://firebasestorage.googleapis.com/v0/b/med-email-builder.firebasestorage.app/o/component-images%2Ffacebook_icon.png?alt=media&token=e6c1979a-8c6e-4c65-9515-ea1720228c5c", href: "#" , altText: "Facebook Icon"},
        { iconSrc: "https://firebasestorage.googleapis.com/v0/b/med-email-builder.firebasestorage.app/o/component-images%2Finstagram_icon.png?alt=media&token=4fbddb4b-d7ff-4830-b01d-0fc11eb76340", href: "#", altText: "Instagram Icon" },
        { iconSrc: "https://firebasestorage.googleapis.com/v0/b/med-email-builder.firebasestorage.app/o/component-images%2Flinkedin_icon.png?alt=media&token=ba56b0ea-bdc6-410e-bf6c-bbfcd581c731", href: "#", altText: "LinkedIn Icon" },
      ], 
      jobCode: "02/26 GL-RMMH-2600016",
      address: "[countries to add appropriate address]"
    },
  },
  {
    type : "raw-html",
    label : "HTML Block",
    category : "basic",
    icon : Code,
    defaultProps: {
      html: "<p>Enter your code in editor</p>",
    },
  },

  {
    type: "elzonris-references",
    label: "References",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      references: "1. Pemmaraju N, et al. <i>N Engl J Med.</i> 2019;380(17):1628-1637.",
      padding: "0 20px 10px 20px",
      fontSize: "10px",
      color: "#646464",
      fontWeight: "normal",
      lineHeight: "12px",
    },
  },
  {
    type: "elzonris-image-text-block",
    label: "image+text block",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      imageTextBullets: true,
      fontSize: "12px",
      lineHeight: "14px",
      markerColor: "#009877",
      imageTextImageSrc: "",
      imageTextImageAlt: "Elzonris image",
      imageTextImageWidth: 167,
      imageTextImagePosition: "left",
      imageTextGap: 16,
      imageTextText1: "First text block",
      textAlign: "left",
      imageTextVerticalAlign: "top",
      padding: "0 20px 10px 20px",
    },
  },
  {
    type: "elzonris-abbreviations",
    label: "Abbreviations",
    category: "elzonris",
    icon: NotepadText,
    defaultProps: {
      abbreviations: "aBC: advanced breast cancer; AI: aromatase inhibitor; ALT: alanine aminotransferase; AST: aspartate aminotransferase; BIRC: blinded imaging review committee; CDK4/6i: cyclin-dependent kinase 4/6 inhibitor; CI: confidence interval; ER+: estrogen receptor-positive; ESR1: estrogen receptor 1; ESR1m: estrogen receptor 1 mutation; ET: endocrine therapy; HER2-: human epidermal growth factor receptor 2-negative; HR: hazard ratio; mBC: metastatic breast cancer; mPFS: median progression-free survival; PFS: progression-free survival.",
      padding: "0 20px 10px 20px",
      fontSize: "10px",
      color: "#646464",
      fontWeight: "normal",
      lineHeight: "12px",
    },
  },

  {
    type: "tryvio-footer",
    label: "TRYVIO Footer",
    category: "idorsia",
    icon: PanelBottom,
    defaultProps: {
      tryvioFooterLogoSrc: `/logo.png`,
      tryvioFooterLogoHref: `https://www.tryviohcp.com/`,
      tryvioFooterLogoAlt: `Tryvio`,
      tryvioFooterEmailLine: `This email was sent to {{Account.PersonEmail}}`,
      tryvioFooterSentByLine: `This email was sent by: Idorsia Pharmaceuticals US Inc.`,
      tryvioFooterAddressLine: `One Radnor Corporate Center, Suite 101, Radnor, PA 19087`,
      tryvioFooterPrivacyText: `We respect your right to privacy - view our Privacy policy.`,
      tryvioFooterPrivacyHref: `https://www.idorsia.us/privacy-policy`,
      tryvioFooterUnsubscribeText: `Unsubscribe`,
      tryvioFooterUnsubscribeHref: `{{unsubscribe_product_link}}`,
      tryvioFooterLinkedinSrc: `/linkedin.png`,
      tryvioFooterLinkedinHref: `https://www.linkedin.com/company/tryvio-aprocitentan/`,
      tryvioFooterLinkedinAlt: `LinkedIn`,
      tryvioFooterCopyrightText: `©2026 Idorsia Pharmaceuticals, Ltd.`,
      tryvioFooterCopyrightHref: `https://www.idorsia.us/`,
      tryvioFooterJobCode: `US-AP-00162 04/26`,
      tryvioFooterIdorsiaLogoSrc: `/Idorsia.png`,
      tryvioFooterIdorsiaLogoHref: `https://www.idorsia.us/`,
      tryvioFooterIdorsiaLogoAlt: `Idorsia logo`,
    },
  },
  {
    type: "tryvio-isi",
    label: "TRYVIO ISI",
    category: "idorsia",
    icon: NotepadText,
    defaultProps: {
      html: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="padding:0 30px;"><tbody><tr><td style="font-weight:700;color:#002D7C;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">INDICATION</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">TRYVIO is an endothelin receptor antagonist (ERA) indicated for the treatment of hypertension in combination with other antihypertensive drugs, to lower blood pressure in adult patients who are not adequately controlled on other drugs. Lowering blood pressure reduces the risk of fatal and nonfatal cardiovascular events, primarily strokes and myocardial infarctions.</td></tr><tr><td height="15" style="font-size:0px;line-height:15px;">&nbsp;</td></tr><tr><td align="center" valign="top"><table width="100%" align="center" border="0" cellspacing="0" cellpadding="0" style="border:2px solid #646464;"><tbody><tr><td style="color:#002D7C;font-family:Arial,sans-serif;font-size:14px;line-height:16px;font-weight:700;padding:10px;">WARNING: EMBRYO‑FETAL TOXICITY</td></tr><tr><td style="padding:5px 10px;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="8" style="color:#5D5D5D;line-height:14px;font-size:12px;">•&nbsp;</td><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">TRYVIO is contraindicated for use during pregnancy because it may cause fetal harm if used by pregnant patients. Therefore in patients who can become pregnant, exclude pregnancy prior to initiation of TRYVIO.</td></tr></tbody></table></td></tr><tr><td style="padding:5px 10px;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="8" style="color:#5D5D5D;line-height:14px;font-size:12px;">•&nbsp;</td><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Advise use of effective contraception before the start of TRYVIO, during treatment and for one month after stopping treatment.</td></tr></tbody></table></td></tr><tr><td style="padding:5px 10px 20px;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="8" style="color:#5D5D5D;line-height:14px;font-size:12px;">•&nbsp;</td><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">When pregnancy is detected, discontinue TRYVIO as soon as possible.</td></tr></tbody></table></td></tr></tbody></table></td></tr><tr><td height="15" style="font-size:0px;line-height:15px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#002D7C;font-family:Arial,sans-serif;font-size:14px;line-height:18px;">IMPORTANT SAFETY INFORMATION</td></tr><tr><td height="20" style="font-size:0px;line-height:20px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#002D7C;font-family:Arial,sans-serif;font-size:14px;line-height:16px;">CONTRAINDICATIONS</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;font-weight:500;padding:5px 0;">TRYVIO is contraindicated:</td></tr><tr><td style="padding:0 0 5px 0;"><table width="100%" border="0" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="8" style="color:#5D5D5D;line-height:14px;font-size:12px;">•&nbsp;</td><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">in patients who are pregnant</td></tr></tbody></table></td></tr><tr><td><table width="100%" border="0" cellspacing="0" cellpadding="0"><tbody><tr><td valign="top" width="8" style="color:#5D5D5D;line-height:14px;font-size:12px;">•&nbsp;</td><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">in patients who are hypersensitive to aprocitentan or any of its excipients</td></tr></tbody></table></td></tr><tr><td height="15" style="font-size:0px;line-height:15px;">&nbsp;</td></tr><tr><td style="font-weight:600;color:#002D7C;font-family:Arial,sans-serif;font-size:14px;line-height:14px;">WARNINGS AND PRECAUTIONS</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Embryo-Fetal Toxicity</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Based on data from animal reproduction studies with endothelin receptor antagonists (ERAs), TRYVIO may cause fetal harm when administered during pregnancy and is contraindicated for use in patients who are pregnant.</td></tr><tr><td height="3" style="font-size:0px;line-height:3px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">The available human data for endothelin receptor antagonists do not establish the presence or absence of fetal harm related to the use of TRYVIO. Counsel patients who can become pregnant about the potential risk to a fetus. Obtain a pregnancy test prior to initiation of treatment with TRYVIO. Advise patients who can become pregnant to use effective contraception during treatment, and for one month after the final dose of TRYVIO. When pregnancy is detected, discontinue TRYVIO as soon as possible.</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:12px;">Hepatotoxicity</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Elevations of aminotransferases and hepatotoxicity are known effects of ERAs, including TRYVIO. Elevations in alanine transaminase (ALT) or aspartate aminotransferase (AST) of greater than 5-fold upper limit of normal (ULN) were observed rarely in patients treated with aprocitentan in the clinical trial, including cases with positive rechallenge. To reduce the risk of potential serious hepatotoxicity, measure serum aminotransferase levels and total bilirubin prior to initiation of treatment and repeat during treatment periodically and as clinically indicated. Do not initiate TRYVIO in patients with elevated aminotransferases (&gt;3 × ULN) or moderate to severe hepatic impairment. Advise patients with symptoms suggesting hepatotoxicity to immediately stop treatment with TRYVIO and seek medical attention. If sustained, unexplained, clinically relevant aminotransferase elevations occur, or if elevations are accompanied by an increase in bilirubin &gt;2 × ULN, or if clinical symptoms of hepatotoxicity occur, discontinue TRYVIO.</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Fluid Retention</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Fluid retention and peripheral edema are known effects of ERAs, including TRYVIO. Edema/fluid retention was reported in 9% of TRYVIO-treated patients. Older age and chronic kidney disease are risk factors. TRYVIO has not been studied in patients with heart failure NYHA stage III–IV, unstable cardiac function, or NTproBNP ≥500 pg/mL. Monitor for signs and symptoms of fluid retention. If clinically significant fluid retention develops, treat appropriately, and consider discontinuation of TRYVIO.</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Hemoglobin Decrease</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Decreases in hemoglobin concentration and hematocrit have occurred following administration of other ERAs and were observed with TRYVIO. A decrease in hemoglobin of &gt;2 g/dL from baseline was observed in 7% of patients compared to 1% of placebo patients. Initiation of TRYVIO is not recommended in patients with severe anemia. Measure hemoglobin prior to initiation of treatment and periodically during treatment as clinically indicated.</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Decreased Sperm Counts</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">TRYVIO, like other ERAs, may have an adverse effect on spermatogenesis. Counsel men about potential effects on fertility.</td></tr><tr><td height="15" style="font-size:0px;line-height:15px;">&nbsp;</td></tr><tr><td style="font-weight:600;color:#002D7C;font-family:Arial,sans-serif;font-size:14px;line-height:16px;">MOST COMMON ADVERSE REACTIONS</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">The most common adverse reactions (more frequent than placebo and ≥2% in TRYVIO-treated patients) are edema/fluid retention and anemia.</td></tr><tr><td height="15" style="font-size:0px;line-height:15px;">&nbsp;</td></tr><tr><td style="font-weight:600;color:#002D7C;font-family:Arial,sans-serif;font-size:14px;line-height:16px;">USE IN SPECIFIC POPULATIONS</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Lactation</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">There are no data on the presence of aprocitentan in human milk. Because of the potential for serious adverse reactions in breastfed infants, advise women not to breastfeed during treatment with TRYVIO.</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">Renal Impairment</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">TRYVIO is not recommended in patients with kidney failure (eGFR &lt;15 mL/min) or on dialysis. Patients with renal impairment are at increased risk of edema/fluid retention.</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:700;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:12px;">Hepatic Impairment</td></tr><tr><td height="5" style="font-size:0px;line-height:5px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#646464;font-family:Arial,sans-serif;font-size:12px;line-height:14px;">TRYVIO is not recommended in patients with moderate and severe hepatic impairment (Child-Pugh class B and C) because these patients may be at increased risk for poor outcomes from hepatotoxicity.</td></tr><tr><td height="10" style="font-size:0px;line-height:10px;">&nbsp;</td></tr><tr><td style="font-weight:400;color:#EE5E17;font-family:Arial,sans-serif;font-size:12px;line-height:16px;">You are encouraged to report negative side effects of prescription drugs to the FDA. Visit www.fda.gov/medwatch or call 1-800-FDA-1088. Please see full <a href="https://www.idorsia.us/dam/jcr:d834ee09-2e6c-443d-b3ac-c111e38f0990/tryvio_pi.pdf" target="_blank" style="text-decoration:underline;color:#EE5E17;">Prescribing Information</a>, including BOXED Warning.</td></tr><tr><td height="20" style="font-size:0px;line-height:20px;">&nbsp;</td></tr></tbody></table>`,
      padding: "0",
    },
  },
  {
    type: "tryvio-references",
    label: "References",
    category: "idorsia",
    icon: NotepadText,
    defaultProps: {
      references: "1. TRYVIO [prescribing information]. Radnor, PA: Idorsia Pharmaceuticals US Inc., 2023.",
      padding: "0 20px 10px 20px",
      fontSize: "12px",
      color: "#646464",
      fontWeight: "normal",
      lineHeight: "14px",
    },
  },
  {
    type: "tryvio-abbreviations",
    label: "Abbreviations",
    category: "idorsia",
    icon: NotepadText,
    defaultProps: {
      abbreviations: "ALT, alanine aminotransferase; AST, aspartate aminotransferase; ERA, endothelin receptor antagonist; eGFR, estimated glomerular filtration rate; NYHA, New York Heart Association; NTproBNP, N-terminal pro-brain natriuretic peptide; ULN, upper limit of normal.",
      padding: "0 20px 10px 20px",
      fontSize: "12px",
      color: "#646464",
      fontWeight: "normal",
      lineHeight: "14px",
    },
  },
  {
    type: "orserdu-isi-select",
    label: "ORSERDU ISI Select",
    category: "custom",
    icon: NotepadText,
    defaultProps: {
      // Heading
      heading: "SELECT IMPORTANT SAFETY INFORMATION",
      headingColor: "#006937",
      headingFontSize: "16px",
      headingPadding: ISI_SELECT_PADDING.heading,
      // Bullet items — each has boldText + normalText
      bulletTextGap: String(DEFAULT_ISI_SELECT_GAP),
      bulletItems: [
        {
          boldText: "The labeling for ORSERDU contains warnings and precautions",
          normalText: " for dyslipidemia and embryo-fetal toxicity.",
          paddingTop: "0",
          paddingBottom: "0",
        },
        {
          boldText: "The most common serious adverse reactions",
          normalText: " in >1% of patients who received ORSERDU were musculoskeletal pain and nausea.",
          paddingTop: "0",
          paddingBottom: "0",
        },
        {
          boldText: "The most common adverse reactions",
          normalText: ", including laboratory abnormalities, in ≥10% of patients who received ORSERDU were musculoskeletal pain, nausea, increased cholesterol, increased AST, increased triglycerides, fatigue, decreased hemoglobin, vomiting, increased ALT, decreased sodium, increased creatinine, decreased appetite, diarrhea, headache, constipation, abdominal pain, hot flush, and dyspepsia.",
          paddingTop: "0",
          paddingBottom: "0",
        },
      ],
      bulletColor: "#69d6b5",
      textColor: "#000000",
      fontSize: "14px",
      lineHeight: "16px",
      backgroundColor: "#ffffff",
      // Footer line
      footerLine: "Please see additional Important Safety Information below.",
      footerPadding: ISI_SELECT_PADDING.footer,
      padding: "0 20px 10px 20px",
    },
  },
];
