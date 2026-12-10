import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  Timestamp,
  setDoc,
  runTransaction,
  orderBy,
} from "firebase/firestore";
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
  listAll,
  getMetadata
} from "firebase/storage";
import { db, firebaseProjectId, storage } from "@/lib/firebase";
import type { EmailTemplate, EmailTemplateVersion, EmailTemplateVersionContent, EmailTemplateVersionKind } from "@/types/template";
import { applyStandardTemplateSources, STANDARD_SOURCE_ID_PREFIX } from "@/lib/standard-template-sources";
import { EmailComponent } from "@/types/email-builder";

// Browser-only drafts created by the legacy fallback use a timestamp ID.
export function isLocalDraftId(id: string): boolean {
  return /^\d{13}$/.test(id);
}

export class TemplateRevisionConflictError extends Error {
  constructor() {
    super("Someone saved a newer draft. Your edits are still open in the builder.");
    this.name = "TemplateRevisionConflictError";
  }
}

const GERON_STANDARD_RTE_TEMPLATE_NAME = "RTE Standard Template";
const GERON_STANDARD_RTE_TEMPLATE_NAMES = new Set([
  "standard templet",
  "standard template",
  GERON_STANDARD_RTE_TEMPLATE_NAME.toLowerCase(),
]);

function isGeronStandardRteTemplate(template: EmailTemplate): boolean {
  return (
    GERON_STANDARD_RTE_TEMPLATE_NAMES.has(template.name.trim().toLowerCase()) &&
    template.brand === "geron" &&
    template.category === "rte"
  );
}

function removeUndefinedDeep(value: any): any {
  if (value === undefined) return undefined;
  if (value === null) return null;

  // Preserve date-like values so Firestore stores real timestamps instead of
  // turning them into empty objects via the object branch below.
  if (value instanceof Date || value instanceof Timestamp || typeof value.toDate === "function") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(removeUndefinedDeep).filter((v) => v !== undefined);
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .map(([k, v]) => [k, removeUndefinedDeep(v)])
        .filter(([_, v]) => v !== undefined)
    );
  }

  return value;
}


//  const parseDate = (value: any) => {
//     if (!value) return new Date();
//     if (value instanceof Timestamp) return value.toDate();
//     if (value instanceof Date) return value;
//     if (typeof value === "string") return new Date(value);
//     return new Date(); // fallback
//   };

const parseDate = (value: any): Date | null => {
  if (!value) return null;

  if (value instanceof Date) return value;
  if (value._methodName === "serverTimestamp") return null;

  if (value.toDate) return value.toDate();

  if (typeof value.seconds === "number") {
    return new Date(value.seconds * 1000);
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

class FirebaseService {
  private templatesCollection = "email-templates";
  private localTemplatesStorageKey = `email-templates:${firebaseProjectId}`;
  private imagesPath = "template-images";
  private isFirebaseAvailable = false;
  private customComponentsCollection = "custom-components";
  private vsbsCollection = "vsbs";
  private vsbImagesPath = "vsb-images";
  private vsbPdfsPath = "vsb-pdfs";

  constructor() {
    this.isFirebaseAvailable = !!db;
    if (!this.isFirebaseAvailable) {
      console.warn("Firebase not available, falling back to localStorage");
    }
  }

  // ── In-memory cache to avoid redundant Firestore reads on every navigation ──
  private _templateCache: { data: EmailTemplate[]; fetchedAt: number } | null = null;
  private templateCacheRevision = 0;
  private readonly CACHE_TTL_MS = 60_000; // 1 minute

  invalidateTemplateCache(): void {
    this._templateCache = null;
    this.templateCacheRevision++;
  }

  // Promote the explicitly requested existing Geron RTE once; new saves remain user-created.
  async getAllTemplates(): Promise<EmailTemplate[]> {
    if (!this.isFirebaseAvailable) {
      const templates = await this.getLocalTemplates();
      const matchingTemplates = templates.filter(isGeronStandardRteTemplate);
      if (matchingTemplates.length !== 1) {
        if (matchingTemplates.length > 1) {
          console.error(
            `Found multiple Geron RTE templates named "${GERON_STANDARD_RTE_TEMPLATE_NAME}"; none were promoted.`,
          );
        }
        return applyStandardTemplateSources(templates);
      }

      const matchingTemplate = matchingTemplates[0];
      if (
        matchingTemplate.name === GERON_STANDARD_RTE_TEMPLATE_NAME &&
        !matchingTemplate.isUserCreated
      ) {
        return applyStandardTemplateSources(templates);
      }

      const promoted = await this.updateLocalTemplate(matchingTemplate.id, {
        name: GERON_STANDARD_RTE_TEMPLATE_NAME,
        isUserCreated: false,
      });
      return applyStandardTemplateSources(templates.map((template) =>
        template.id === matchingTemplate.id && promoted ? promoted : template,
      ));
    }

    // Return cached result if still fresh
    if (
      this._templateCache &&
      Date.now() - this._templateCache.fetchedAt < this.CACHE_TTL_MS
    ) {
      return this._templateCache.data;
    }

    const revision = this.templateCacheRevision;
    try {
      const querySnapshot = await getDocs(collection(db, this.templatesCollection));
      const templates: EmailTemplate[] = [];

      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        templates.push({
          id: docSnap.id,
          ...data,
          createdAt: parseDate(data.createdAt),
          updatedAt: parseDate(data.updatedAt),
        } as EmailTemplate);
      });

      const ids = new Set(templates.map(template => template.id));
      const local = await this.getLocalTemplates(ids.size === 0);
      templates.push(...local.filter(template =>
        !ids.has(template.id) && (template.isUserCreated ? isLocalDraftId(template.id) : ids.size === 0),
      ));

      const geronRteTemplates = templates.filter(template => ids.has(template.id) && isGeronStandardRteTemplate(template));
      if (geronRteTemplates.length === 1) {
        const template = geronRteTemplates[0];
        if (
          template.name !== GERON_STANDARD_RTE_TEMPLATE_NAME ||
          template.isUserCreated
        ) {
          try {
            await updateDoc(doc(db, this.templatesCollection, template.id), {
              name: GERON_STANDARD_RTE_TEMPLATE_NAME,
              isUserCreated: false,
              updatedAt: new Date(),
            });
            template.name = GERON_STANDARD_RTE_TEMPLATE_NAME;
            template.isUserCreated = false;
            template.updatedAt = new Date();
          } catch (error) {
            console.error("Failed to promote the Geron RTE standard template:", error);
          }
        }
      } else if (geronRteTemplates.length > 1) {
        console.error(
          `Found multiple Geron RTE templates named "${GERON_STANDARD_RTE_TEMPLATE_NAME}"; none were promoted.`,
        );
      }

      if (revision !== this.templateCacheRevision) return this.getAllTemplates();

      const resolved = applyStandardTemplateSources(templates);
      this._templateCache = { data: resolved, fetchedAt: Date.now() };
      return resolved;
    } catch (error) {
      console.error(
        "Failed to load templates from Firebase, falling back to localStorage:",
        error
      );
      return applyStandardTemplateSources(await this.getLocalTemplates());
    }
  }

  /**
   * One-time admin/init operation — deduplicates, fixes brands, seeds missing
   * standard templates. Call this from an admin route or on first app boot,
   * NOT from getAllTemplates() on every dashboard load.
   */
  async seedAndNormalizeTemplates(): Promise<void> {
    if (!this.isFirebaseAvailable) return;
    try {
      const querySnapshot = await getDocs(collection(db, this.templatesCollection));
      const templates: EmailTemplate[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        templates.push({ id: docSnap.id, ...data, createdAt: parseDate(data.createdAt), updatedAt: parseDate(data.updatedAt) } as EmailTemplate);
      });

      const CANONICAL_NAMES = [
        "Orserdu RTE", "Orserdu SFMC", "Orserdu Unbranded",
        "Elzonris RTE", "Elzonris SFMC", "Elzonris Unbranded",
        "Ferring RTE", "Idorsia_RTE", GERON_STANDARD_RTE_TEMPLATE_NAME,
      ];
      const canonicalNames = new Set(CANONICAL_NAMES.map((name) => name.toLowerCase()));

      const standardTemplates = templates.filter(t => !t.isUserCreated);
      const userTemplates = templates.filter(t => t.isUserCreated);

      // Delete legacy / unknown standard templates
      const legacyToDelete = standardTemplates.filter(
        (template) => !canonicalNames.has(template.name.trim().toLowerCase()),
      );
      for (const t of legacyToDelete) {
        try { await deleteDoc(doc(db, this.templatesCollection, t.id)); } catch {}
      }

      // Deduplicate: keep only the first per canonical name
      const seen = new Set<string>();
      const dupes: EmailTemplate[] = [];
      const canonical: EmailTemplate[] = [];
      for (const t of standardTemplates.filter(
        (template) => canonicalNames.has(template.name.trim().toLowerCase()),
      )) {
        const normalizedName = t.name.trim().toLowerCase();
        if (seen.has(normalizedName)) { dupes.push(t); }
        else { seen.add(normalizedName); canonical.push(t); }
      }
      for (const t of dupes) {
        try { await deleteDoc(doc(db, this.templatesCollection, t.id)); } catch {}
      }

      const SEED_MAP: Record<string, { source: string; brand: string; sourceId?: string }> = {
        "Orserdu RTE":        { source: "testesr1 (Copy)", sourceId: "i7hzXSuLJNkz2UwDFSbw", brand: "orserdu" },
        "Elzonris RTE":       { source: "MAT-US-TAG-00227-v2_BPDCN_Skin lesions_RTE", brand: "elzonris" },
        "Elzonris Unbranded": { source: "MAT-US-TAG-00334_Speaker-Program-Invite",     brand: "elzonris" },
        "Elzonris SFMC":      { source: "MAT-US-TAG-00291_v2",                         brand: "elzonris" },
        "Orserdu Unbranded":  { source: "75.1300",                                     brand: "orserdu"  },
        "Ferring RTE":        { source: "Ferring RTE",                                 brand: "ferring"  },
        "Idorsia_RTE":        { source: "US-AP-00135_Idorsia_RTE_Tryvio",              brand: "idorsia"  },
      };
      const sampleMap = new Map(this.getSampleTemplates().map(s => [s.name, s]));

      for (const t of canonical) {
        const expected = sampleMap.get(t.name);
        const seedConfig = SEED_MAP[t.name];
        if (!expected && !seedConfig) continue;
        const currentBrand = (t as any).brand;
        const expectedBrand = seedConfig?.brand ?? expected?.brand;
        const wrongBrand = expectedBrand ? currentBrand !== expectedBrand : false;
        const isBlank = !t.components || t.components.length <= 2;

        if (seedConfig && (isBlank || wrongBrand)) {
          const needle = seedConfig.source.toLowerCase().trim();
          const sourceTemplate = [...templates, ...userTemplates].find(src => {
            if (seedConfig.sourceId) return src.id === seedConfig.sourceId;
            const srcName = (src.name ?? "").toLowerCase().trim();
            return srcName === needle || srcName.includes(needle) || needle.includes(srcName);
          });
          if (sourceTemplate && sourceTemplate.components?.length > 0) {
            try {
              await updateDoc(doc(db, this.templatesCollection, t.id), {
                brand: seedConfig.brand,
                components: sourceTemplate.components,
                option2Components: sourceTemplate.option2Components ?? [],
                option3Components: sourceTemplate.option3Components ?? [],
                optionMode: sourceTemplate.optionMode ?? "single",
                optionSubMode: sourceTemplate.optionSubMode ?? "header-only",
                preheaderText: sourceTemplate.preheaderText ?? "",
                updatedAt: new Date(),
              });
            } catch {}
          }
        } else if (!seedConfig && expected && wrongBrand) {
          try {
            await updateDoc(doc(db, this.templatesCollection, t.id), {
              brand: expected.brand,
              components: expected.components,
              updatedAt: new Date(),
            });
          } catch {}
        }
      }

      const missingNames = CANONICAL_NAMES.filter(n => !seen.has(n) && sampleMap.has(n));
      for (const template of this.getSampleTemplates().filter(s => missingNames.includes(s.name))) {
        await this.createTemplate(template);
      }

      // Bust cache so next getAllTemplates() returns fresh data
      this.invalidateTemplateCache();
    } catch (error) {
      console.error("seedAndNormalizeTemplates failed:", error);
    }
  }

  async getTemplate(id: string): Promise<EmailTemplate | null> {
    if (id.startsWith(STANDARD_SOURCE_ID_PREFIX)) {
      return (await this.getAllTemplates()).find(template => template.id === id) ?? null;
    }
    if (!this.isFirebaseAvailable || isLocalDraftId(id)) {
      return this.getLocalTemplate(id);
    }

    try {
      const docRef = doc(db, this.templatesCollection, id);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          createdAt: parseDate(data.createdAt),
          updatedAt: parseDate(data.updatedAt),
        } as EmailTemplate;
      }

      return id.startsWith("sample-") ? this.getLocalTemplate(id) : null;
    } catch (error) {
      console.error(
        "Failed to get template from Firebase, falling back to localStorage:",
        error
      );
      return this.getLocalTemplate(id);
    }
  }

  async getCustomComponents(): Promise<EmailComponent[] | null> {
    if (!this.isFirebaseAvailable) {
      return null;
    }

    try {
      const querySnapshot = await getDocs(
        collection(db, this.customComponentsCollection)
      );
      const components: EmailComponent[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        components.push({
          id: doc.id,
          ...data,
          createdAt: parseDate(data.createdAt),
          updatedAt: parseDate(data.updatedAt),
        } as unknown as EmailComponent);
      });
      return components;
    } catch (error) {
      console.error(
        "Failed to load custom components from Firebase:",
        error
      );
      return null;
    }
  }

  async saveCustomComponent(component: EmailComponent): Promise<EmailComponent> {
    if (!this.isFirebaseAvailable) {
      return component;
    }

    try {
      const docRef = doc(db, this.customComponentsCollection, component.id); // your custom ID
      await setDoc(docRef, {
        ...removeUndefinedDeep(component),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return { ...component };
    } catch (error) {
      console.error("Failed to save custom component:", error);
      throw error;
    }
  }

  async deleteCustomComponent(id: string): Promise<boolean> {
    if (!this.isFirebaseAvailable) {
      return true; // Fallback to local deletion
    }
    try {
      const docRef = doc(db, this.customComponentsCollection, id);
      await deleteDoc(docRef);
      return true;
    } catch (error) {
      console.error("Failed to delete custom component:", error);
      return false;
    }
  }


  async createTemplate(
    data: Omit<EmailTemplate, "id" | "createdAt" | "updatedAt">
  ): Promise<EmailTemplate> {
    if (!this.isFirebaseAvailable) {
      return this.createLocalTemplate(data);
    }

    try {
      const cleanData = removeUndefinedDeep({
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const docRef = await addDoc(
        collection(db, this.templatesCollection),
        cleanData
      );

      this.invalidateTemplateCache();
      return {
        id: docRef.id,
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (error) {
      console.error("Failed to create template in Firebase:", error);
      throw error;
    }
  }

  async updateTemplate(
    id: string,
    updates: Partial<EmailTemplate>,
    expectedUpdatedAt?: Date | null
  ): Promise<EmailTemplate | null> {
    if (!this.isFirebaseAvailable || isLocalDraftId(id)) {
      return this.updateLocalTemplate(id, updates);
    }
    const { createdAt, updatedAt, ...safeUpdates } = updates;
    try {
      const docRef = doc(db, this.templatesCollection, id);

      if (expectedUpdatedAt !== undefined) {
        const updated = await runTransaction(db, async transaction => {
          const snapshot = await transaction.get(docRef);
          const current = snapshot.data();
          if (!current || parseDate(current.updatedAt)?.getTime() !== expectedUpdatedAt?.getTime()) {
            throw new TemplateRevisionConflictError();
          }
          const updatedAt = new Date(Math.max(Date.now(), (expectedUpdatedAt?.getTime() ?? 0) + 1));
          transaction.update(docRef, { ...removeUndefinedDeep(safeUpdates), updatedAt });
          return { ...current, ...removeUndefinedDeep(safeUpdates), id, createdAt: parseDate(current.createdAt), updatedAt } as EmailTemplate;
        });
        this.invalidateTemplateCache();
        return updated;
      }

      await updateDoc(docRef, {
        ...removeUndefinedDeep(safeUpdates),
        updatedAt: new Date(),
      });
      this.invalidateTemplateCache();
      const snap = await getDoc(docRef);
      const data = snap.data();

      if (!data?.updatedAt || data.updatedAt._methodName) {
        // Firestore hasn't resolved yet — wait one tick
        await new Promise(r => setTimeout(r, 100));
        return this.getTemplate(id);
      }

      return {
        id,
        ...data,
        createdAt: parseDate(data.createdAt),
        updatedAt: parseDate(data.updatedAt),
      } as EmailTemplate;
    } catch (error) {
      console.error("Failed to update template in Firebase:", error);
      throw error;
    }
  }

  async listTemplateVersions(templateId: string): Promise<EmailTemplateVersion[]> {
    const versions = collection(db, this.templatesCollection, templateId, "versions");
    const snapshot = await getDocs(query(versions, orderBy("savedAt", "desc")));
    return snapshot.docs.flatMap(entry => {
      const data = entry.data();
      if (!Array.isArray(data.content?.components)) return [];
      return [{
        id: entry.id,
        name: data.name,
        content: data.content,
        kind: data.kind ?? (data.name === "Before draft save" ? "draft" : "named"),
        savedAt: parseDate(data.savedAt),
      }];
    });
  }

  async saveTemplateVersion(
    templateId: string,
    name: string,
    content: EmailTemplateVersionContent,
    kind: EmailTemplateVersionKind = "named",
  ): Promise<void> {
    const versions = collection(db, this.templatesCollection, templateId, "versions");
    await addDoc(versions, removeUndefinedDeep({ name, content, kind, savedAt: new Date() }));
  }

  async updateTemplateName(id: string, name: string): Promise<EmailTemplate | null> {
    if (!this.isFirebaseAvailable || isLocalDraftId(id)) {
      return this.updateLocalTemplate(id, { name });
    }

    try {
      const docRef = doc(db, this.templatesCollection, id);
      await updateDoc(docRef, { name, updatedAt: new Date() });
      const snap = await getDoc(docRef);
      const data = snap.data();
      if (!snap.exists() || !data) return null;

      this.invalidateTemplateCache();
      return {
        id,
        ...data,
        createdAt: parseDate(data.createdAt),
        updatedAt: parseDate(data.updatedAt),
      } as EmailTemplate;
    } catch (error) {
      console.error("Failed to rename template in Firebase:", error);
      throw error;
    }
  }

  async deleteTemplate(id: string): Promise<boolean> {
    if (!this.isFirebaseAvailable || isLocalDraftId(id)) {
      return this.deleteLocalTemplate(id);
    }

    try {
      const docRef = doc(db, this.templatesCollection, id);
      await deleteDoc(docRef);
      this.invalidateTemplateCache();
      return true;
    } catch (error) {
      console.error(
        "Failed to delete template from Firebase, falling back to localStorage:",
        error
      );
      return this.deleteLocalTemplate(id);
    }
  }

  async duplicateTemplate(id: string): Promise<EmailTemplate> {
    const template = await this.getTemplate(id);
    if (!template) throw new Error("Template not found");

    const result = await this.createTemplate({
      name: `${template.name} (Copy)`,
      description: template.description,
      category: template.category,
      brand: template.brand,
      components: this.deepCloneComponents(template.components),
      optionMode: template.optionMode || "single",
      optionSubMode: template.optionSubMode,
      option2Components: template.option2Components ? this.deepCloneComponents(template.option2Components) : undefined,
      option3Components: template.option3Components ? this.deepCloneComponents(template.option3Components) : undefined,
      preheaderText: template.preheaderText,
      isUserCreated: true,
    });
    this.invalidateTemplateCache();
    return result;
  }

  async getStorageUsage(templateId?: string): Promise<number> {
    if (!this.isFirebaseAvailable || !storage) {
      return 0;
    }

    try {
      const folderPath = `${this.imagesPath}/${templateId}`


      const folderRef = ref(storage, folderPath);
      const listResult = await listAll(folderRef);

      let totalSize = 0;

      // Get metadata for each file and sum up sizes
      const metadataPromises = listResult.items.map(async (itemRef) => {
        const metadata = await getMetadata(itemRef);
        return metadata.size; // Size in bytes
      });

      const sizes = await Promise.all(metadataPromises);
      totalSize = sizes.reduce((sum, size) => sum + size, 0);

      return totalSize; // Returns size in bytes
    } catch (error) {
      console.error("Failed to get storage usage:", error);
      return 0;
    }
  }

  async getTemplateImages(templateId: string): Promise<string[]> {
    if (!this.isFirebaseAvailable || !storage || !templateId) {
      return [];
    }

    try {
      const folderPath = `${this.imagesPath}/${templateId}`;
      const folderRef = ref(storage, folderPath);
      const listResult = await listAll(folderRef);

      const urlPromises = listResult.items.map(async (itemRef) => {
        return await getDownloadURL(itemRef);
      });

      return await Promise.all(urlPromises);
    } catch (error) {
      console.error("Failed to fetch template images:", error);
      return [];
    }
  }

  // Image operations
  async uploadImage(file: File, templateId?: string): Promise<string> {
    if (!this.isFirebaseAvailable || !storage) {
      return URL.createObjectURL(file);
    }

    try {
      if (!templateId) {
        return "PATH_NOT_FOUND"
      }

      const fileName = `${Date.now()}-${file.name}`;
      const imagePath = `${this.imagesPath}/${templateId}/${fileName}`

      const imageRef = ref(storage, imagePath);

      const snapshot = await uploadBytes(imageRef, file);
      const downloadURL = await getDownloadURL(snapshot.ref);

      return downloadURL;
    } catch (error) {
      console.error("Failed to upload image to Firebase:", error);
      throw error; // Throw instead of fallback so you can handle the error appropriately
    }
  }

  async deleteImage(imageUrl: string): Promise<boolean> {
    if (!this.isFirebaseAvailable || !storage || imageUrl.startsWith("blob:")) {
      return true; // Can't delete blob URLs, but that's okay
    }

    try {
      const imageRef = ref(storage, imageUrl);
      await deleteObject(imageRef);
      return true;
    } catch (error) {
      console.error("Failed to delete image from Firebase:", error);
      return false;
    }
  }

  // LocalStorage fallback methods
  private async getLocalTemplates(seedStandards = true): Promise<EmailTemplate[]> {
    try {
      const stored = localStorage.getItem(this.localTemplatesStorageKey);
      const STANDARD_NAMES = [
        "Orserdu RTE", "Orserdu SFMC", "Orserdu Unbranded",
        "Elzonris RTE", "Elzonris SFMC", "Elzonris Unbranded",
      ];

      if (!stored) {
        if (!seedStandards) return [];
        const sampleTemplates = this.getSampleTemplates().map(
          (template, index) => ({
            ...template,
            id: `sample-${index + 1}`,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
        );
        localStorage.setItem(this.localTemplatesStorageKey, JSON.stringify(sampleTemplates));
        return sampleTemplates;
      }

      function templatesWithDates(items: any[]): EmailTemplate[] {
        return items.map((t: any) => ({
          ...t,
          createdAt: new Date(t.createdAt),
          updatedAt: new Date(t.updatedAt),
        }));
      }

      let templates = templatesWithDates(JSON.parse(stored));
      if (!seedStandards) return templates;

      // Seed any missing standard templates
      const existingNames = templates.filter((t: EmailTemplate) => !t.isUserCreated).map((t: EmailTemplate) => t.name);
      const missing = this.getSampleTemplates().filter(s => !existingNames.includes(s.name));
      if (missing.length > 0) {
        const newOnes = missing.map((t, i) => ({
          ...t,
          id: `sample-${Date.now()}-${i}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        }));
        templates = [...templates, ...newOnes];
        localStorage.setItem(this.localTemplatesStorageKey, JSON.stringify(templates));
      }

      return templates;
    } catch (error) {
      console.error("Failed to load templates from localStorage:", error);
      return [];
    }
  }

  private async getLocalTemplate(id: string): Promise<EmailTemplate | null> {
    const templates = await this.getLocalTemplates(!isLocalDraftId(id));
    return templates.find((t) => t.id === id) || null;
  }

  private async createLocalTemplate(
    data: Omit<EmailTemplate, "id" | "createdAt" | "updatedAt">
  ): Promise<EmailTemplate> {
    const templates = await this.getLocalTemplates();
    const newTemplate: EmailTemplate = {
      ...data,
      id: Date.now().toString(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    templates.unshift(newTemplate);
    localStorage.setItem(this.localTemplatesStorageKey, JSON.stringify(templates));
    this.invalidateTemplateCache();
    return newTemplate;
  }

  private async updateLocalTemplate(
    id: string,
    updates: Partial<EmailTemplate>
  ): Promise<EmailTemplate | null> {
    const templates = await this.getLocalTemplates(!isLocalDraftId(id));
    const index = templates.findIndex((t) => t.id === id);
    if (index === -1) return null;

    templates[index] = {
      ...templates[index],
      ...updates,
      updatedAt: new Date(),
    };
    localStorage.setItem(this.localTemplatesStorageKey, JSON.stringify(templates));
    this.invalidateTemplateCache();
    return templates[index];
  }

  private async deleteLocalTemplate(id: string): Promise<boolean> {
    const templates = await this.getLocalTemplates(!isLocalDraftId(id));
    const filtered = templates.filter((t) => t.id !== id);
    if (filtered.length === templates.length) return false;

    localStorage.setItem(this.localTemplatesStorageKey, JSON.stringify(filtered));
    this.invalidateTemplateCache();
    return true;
  }

  // Helper methods
  private deepCloneComponents(components: any[]): any[] {
    return components.map((component) => ({
      ...component,
      id: `${component.type}-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`,
      children: component.children
        ? this.deepCloneComponents(component.children)
        : undefined,
    }));
  }

  private getSampleTemplates(): Array<
    Omit<Omit<EmailTemplate, "id" | "createdAt" | "updatedAt">, "components"> & {
      components: any[];
    }
  > {
    // Minimal placeholder component — just a header image slot and a text block
    const placeholderComponents = (brandLabel: string) => [
      {
        id: `header-${brandLabel}-1`,
        type: "header-image",
        src: "/header-placeholder.png",
        imageAlt: `${brandLabel} Header`,
        width: "100%",
        height: "auto",
        maxWidth: "600px",
      },
      {
        id: `body-${brandLabel}-1`,
        type: "text",
        content: `<p style="color:#333333;font-family:Arial,sans-serif;">Add your ${brandLabel} email content here.</p>`,
        fontSize: "14px",
        color: "#333333",
        textAlign: "left",
        fontWeight: "normal",
        padding: "20px 20px 10px 20px",
        backgroundColor: "#ffffff",
      },
    ];

    return [
      // ── Orserdu ───────────────────────────────────────────────────────────
      {
        name: "Orserdu RTE",
        description: "Orserdu RTE email template — edit to build your content",
        category: "rte",
        brand: "orserdu",
        components: placeholderComponents("Orserdu"),
        isUserCreated: false,
      },
      {
        name: "Orserdu SFMC",
        description: "Orserdu SFMC email template — edit to build your content",
        category: "sfmc",
        brand: "orserdu",
        components: placeholderComponents("Orserdu"),
        isUserCreated: false,
      },
      {
        name: "Orserdu Unbranded",
        description: "Orserdu Unbranded email template — edit to build your content",
        category: "unbranded",
        brand: "orserdu",
        components: placeholderComponents("Orserdu"),
        isUserCreated: false,
      },
      // ── Ferring ──────────────────────────────────────────────────────────
      {
        name: "Ferring RTE",
        description: "Ferring RTE email template — edit to build your content",
        category: "rte",
        brand: "ferring",
        components: placeholderComponents("Ferring"),
        isUserCreated: false,
      },
      {
        name: "Ferring SFMC",
        description: "Ferring SFMC email template — edit to build your content",
        category: "sfmc",
        brand: "ferring",
        components: placeholderComponents("Ferring"),
        isUserCreated: false,
      },
      {
        name: "Ferring Unbranded",
        description: "Ferring Unbranded email template — edit to build your content",
        category: "unbranded",
        brand: "ferring",
        components: placeholderComponents("Ferring"),
        isUserCreated: false,
      },
      {
        name: "Elzonris RTE",
        description: "Elzonris RTE email template — edit to build your content",
        category: "rte",
        brand: "elzonris",
        components: placeholderComponents("Elzonris"),
        isUserCreated: false,
      },
      {
        name: "Elzonris SFMC",
        description: "Elzonris SFMC email template — edit to build your content",
        category: "sfmc",
        brand: "elzonris",
        components: placeholderComponents("Elzonris"),
        isUserCreated: false,
      },
      {
        name: "Elzonris Unbranded",
        description: "Elzonris Unbranded email template — edit to build your content",
        category: "unbranded",
        brand: "elzonris",
        components: placeholderComponents("Elzonris"),
        isUserCreated: false,
      },
      // ── Idorsia ───────────────────────────────────────────────────────────
      {
        name: "Idorsia_RTE",
        description: "Idorsia RTE email template — TRYVIO",
        category: "rte",
        brand: "idorsia",
        components: placeholderComponents("Idorsia"),
        isUserCreated: false,
      },
    ];
  }
  // VSB Operations
  async getVSBs(templateId: string): Promise<any[]> {
    if (!this.isFirebaseAvailable) return [];
    try {
      // Requires Firestore composite index: templateId ASC
      const q = query(
        collection(db, this.vsbsCollection),
        where("templateId", "==", templateId)
      );
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          createdAt: data.createdAt?.toDate?.() || data.createdAt,
          updatedAt: data.updatedAt?.toDate?.() || data.updatedAt,
        };
      });
    } catch (error) {
      console.error("Failed to fetch VSBs:", error);
      throw error;
    }
  }

  async getAllAllVSBs(): Promise<any[]> {
    if (!this.isFirebaseAvailable) return [];
    try {
      const q = query(collection(db, this.vsbsCollection));
      const querySnapshot = await getDocs(q);
      const vsbs: any[] = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        vsbs.push({
          id: doc.id,
          ...data,
          createdAt: data.createdAt?.toDate?.() || data.createdAt,
          updatedAt: data.updatedAt?.toDate?.() || data.updatedAt,
        });
      });
      return vsbs;
    } catch (error) {
      console.error("Failed to fetch all VSBs:", error);
      return [];
    }
  }

  async createVSB(data: any): Promise<any> {
    if (!this.isFirebaseAvailable) throw new Error('VSB storage is unavailable. Please reload and try again.');
    try {
      const docRef = await addDoc(collection(db, this.vsbsCollection), {
        ...removeUndefinedDeep(data),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return { id: docRef.id, ...data };
    } catch (error) {
      console.error("Failed to create VSB:", error);
      throw error;
    }
  }

  async updateVSB(id: string, updates: any): Promise<boolean> {
    if (!this.isFirebaseAvailable) return false;
    try {
      const docRef = doc(db, this.vsbsCollection, id);
      await updateDoc(docRef, {
        ...removeUndefinedDeep(updates),
        updatedAt: new Date(),
      });
      return true;
    } catch (error) {
      console.error("Failed to update VSB:", error);
      return false;
    }
  }

  async deleteVSB(id: string): Promise<boolean> {
    if (!this.isFirebaseAvailable) return false;
    try {
      await deleteDoc(doc(db, this.vsbsCollection, id));
      return true;
    } catch (error) {
      console.error("Failed to delete VSB:", error);
      return false;
    }
  }

  async uploadVSBImage(file: File, templateId: string): Promise<string> {
    if (!this.isFirebaseAvailable || !storage) return "";
    try {
      const fileName = `${Date.now()}-${file.name}`;
      const imagePath = `${this.vsbImagesPath}/${templateId}/${fileName}`;
      const imageRef = ref(storage, imagePath);
      const snapshot = await uploadBytes(imageRef, file);
      return await getDownloadURL(snapshot.ref);
    } catch (error) {
      console.error("Failed to upload VSB image:", error);
      return "";
    }
  }

  async uploadVSBPDF(blob: Blob, templateId: string, vsbId: string): Promise<string> {
    if (!this.isFirebaseAvailable || !storage) return "";
    try {
      const fileName = `vsb_${Date.now()}.pdf`;
      const pdfPath = `${this.vsbPdfsPath}/${templateId}/${vsbId}/${fileName}`;
      const pdfRef = ref(storage, pdfPath);
      const snapshot = await uploadBytes(pdfRef, blob);
      return await getDownloadURL(snapshot.ref);
    } catch (error) {
      console.error("Failed to upload VSB PDF:", error);
      return "";
    }
  }

}

export const firebaseService = new FirebaseService();
