"use client"

export const dynamic = 'force-dynamic';

import { commitBuilderField, handleBuilderSave } from "@/lib/builder-save-shortcut";
import { handleBuilderDelete } from "@/lib/builder-delete-shortcut";
import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import nextDynamic from "next/dynamic";
import { LoadingSpinner } from "@/components/loading-spinner";
import { Button } from "@/components/ui/button";
import { Eye, ArrowLeft, Save, FileText, RotateCcw, Lock, LayoutTemplate, Undo2, Redo2, HistoryIcon, Pencil, Check, X, ChevronRight, ArrowUp, ArrowDown, Trash2, Minus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useEmailBuilderStore } from "@/store/email-builder-store";
import { firebaseService, isLocalDraftId } from "@/services/firebase-service";
import { toast } from "sonner";
import { matchesBrand } from "@/lib/brand-filter"
import { useLoggedInUserStore } from "@/store/logged-in-user";
import type { BrandId, EmailTemplateVersion, EmailTemplateVersionContent } from "@/types/template";
import type { Brand } from "@/components/brand-selection-modal";

// ── Lazy-loaded panels (kept out of the initial bundle) ────────────────────
import React from "react";
// EmailCanvas uses forwardRef internally, so we import it directly to preserve
// ref forwarding. next/dynamic's LoadableComponent wrapper drops refs even with
// the React.forwardRef workaround, causing the console warning.
import { BuilderToolbarContext, type SelectionColor } from "@/components/builder-toolbar-context";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmailCanvas } from "@/components/email-canvas";
const ComponentPalette = nextDynamic(
  () => import("@/components/component-palette").then((m) => ({ default: m.ComponentPalette })),
  { ssr: false, loading: () => <BuilderPanelShimmer className="w-72" /> }
);
const PropertiesPanel = nextDynamic(
  () => import("@/components/properties-panel").then((m) => ({ default: m.PropertiesPanel })),
  { ssr: false, loading: () => <BuilderPanelShimmer className="w-80" /> }
);
const ExportPanel = nextDynamic(
  () => import("@/components/export-panel").then((m) => ({ default: m.ExportPanel })),
  { ssr: false }
);
const SaveTemplateDialog = nextDynamic(
  () => import("@/components/save-template-dialog").then((m) => ({ default: m.SaveTemplateDialog })),
  { ssr: false }
);
const UnsavedChangesDialog = nextDynamic(
  () => import("@/components/unsaved-changes-dialog").then((m) => ({ default: m.UnsavedChangesDialog })),
  { ssr: false }
);
const EmailPreviewModal = nextDynamic(
  () => import("@/components/email-previw-dalog"),
  { ssr: false }
);
const EditorModeDialog = nextDynamic(
  () => import("@/components/editor-mode-dialog").then((m) => ({ default: m.EditorModeDialog })),
  { ssr: false }
);

// ── Shimmer placeholder for panels while they load ────────────────────────
function BuilderPanelShimmer({ className = "" }: { className?: string }) {
  return (
    <div className={`animate-pulse bg-white border-r border-gray-200 ${className}`}>
      <div className="p-4 border-b border-gray-100">
        <div className="h-3 w-24 bg-gray-200 rounded" />
      </div>
      <div className="p-3 space-y-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-10 bg-gray-100 rounded-lg" style={{ opacity: 1 - i * 0.09 }} />
        ))}
      </div>
    </div>
  );
}

export default function EmailBuilder() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const templateId = searchParams.get("template");
  const isCopy = searchParams.get("copy") === "true";
  const isEdit = searchParams.get("edit") === "true";
  const keepImages = searchParams.get("keepImages") === "true";
  const urlTemplateName = searchParams.get("name") || "";
  // Brand selected on the landing page — defaults to "orserdu" if not set
  const selectedBrand = (searchParams.get("brand") || "orserdu") as Brand;

  const {
    currentTemplate,
    components,
    selectedComponent,
    previewMode,
    customComponents,
    hasComponentChanges,
    hasUnsavedTemplate,
    isNewTemplate,
    isWorkingCopy,
    workingCopySource,
    loading,
    saving,
    preheaderText,
    optionMode,
    optionSubMode,
    activeOption,
    option2Components,
    option3Components,
    setCurrentTemplate,
    setOriginalTemplate,
    setComponents,
    setOriginalComponents,
    startWorkingCopy,
    addComponent,
    updateComponent,
    deleteComponent,
    moveComponent,
    duplicateComponent,
    setSelectedComponent,
    setPreviewMode,
    addCustomComponent,
    setLoading,
    setSaving,
    markAsNewTemplate,
    resetComponentChanges,
    loadCustomComponents,
    loadTemplateImages,
    clearAll,
    setActiveOption,
    getActiveComponents,
    ensureThreeOptions,
    markComponentsSaved,
    applyOptionConfiguration,
    undo,
    redo,
    past,
    future,
  } = useEmailBuilderStore();

  const activeBrand = currentTemplate?.brand ?? workingCopySource?.brand ?? selectedBrand;

  const [canvasZoom, setCanvasZoom] = useState(100);
  const zoomLevels = [...new Set([50, 75, 100, 125, 150, 200, canvasZoom])].sort((a, b) => a - b);
  const zoomIndex = zoomLevels.indexOf(canvasZoom);
  const [batchSelection, setBatchSelection] = useState<string[]>([]);
  const canvasViewportRef = useRef<HTMLDivElement>(null);
  useEffect(() => setBatchSelection([]), [activeOption, templateId, previewMode]);
  useEffect(() => {
    const viewport = canvasViewportRef.current;
    if (!viewport) return;
    const zoom = (event: WheelEvent) => {
      if ((!event.ctrlKey && !event.metaKey) || !(event.target instanceof Element) || !event.target.closest("[data-builder-zoom-area]")) return;
      event.preventDefault();
      setCanvasZoom(value => Math.max(50, Math.min(200, value + (event.deltaY < 0 ? 10 : -10))));
    };
    viewport.addEventListener("wheel", zoom, { passive: false });
    return () => viewport.removeEventListener("wheel", zoom);
  }, [loading]);

  const editBatch = useCallback((action: "up" | "down" | "delete") => {
    useEmailBuilderStore.getState().editComponentSelection(batchSelection, action);
    if (action === "delete") setBatchSelection([]);
  }, [batchSelection]);

  const addComponentToOption = useEmailBuilderStore((s) => s.addComponentToOption);
  const renameTemplate = useEmailBuilderStore((s) => s.renameTemplate);

  // ── Inline rename state ───────────────────────────────────────────────────
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);
  const renameInProgress = useRef(false);

  useEffect(() => {
    try {
      localStorage.removeItem("email_builder_autosave");
    } catch (error) {
      console.error("Failed to remove the obsolete editor auto-save:", error);
    }
  }, []);

  const startRename = () => {
    setRenameValue(currentTemplate?.name || workingCopySource?.name || "Untitled");
    setIsRenaming(true);
    setTimeout(() => renameInputRef.current?.select(), 0);
  };

  const commitRename = async () => {
    if (renameInProgress.current) return;
    const trimmed = renameValue.trim();
    const currentName = currentTemplate?.name || workingCopySource?.name || "Untitled";
    if (!trimmed || trimmed === currentName) {
      setIsRenaming(false);
      return;
    }

    renameInProgress.current = true;
    try {
      if (currentTemplate?.id) {
        const updated = await firebaseService.updateTemplateName(currentTemplate.id, trimmed);
        if (!updated) throw new Error("Template rename was not saved");
      } else {
        throw new Error("Save this emailer before renaming it.");
      }
      renameTemplate(trimmed);
      toast.success("Emailer renamed");
    } catch (error) {
      toast.error("Failed to rename emailer. Please try again.");
      renameInProgress.current = false;
      return;
    }
    renameInProgress.current = false;
    setIsRenaming(false);
  };

  const cancelRename = () => setIsRenaming(false);

  const [saveTemplateDialog, setSaveTemplateDialog] = useState(false);
  const [unsavedDialog, setUnsavedDialog] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null);
  const [modeDialogOpen, setModeDialogOpen] = useState(false);
  const [awaitingModeSelection, setAwaitingModeSelection] = useState(false);
  const [savedTemplateId, setSavedTemplateId] = useState<string | null>(null);
  const [createVsbAfterSave, setCreateVsbAfterSave] = useState(false);
  const [copyToDialogOpen, setCopyToDialogOpen] = useState(false);
  const [copyToTargets, setCopyToTargets] = useState<(1 | 2 | 3)[]>([]);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [openPreview, setOpenPreview] = useState(false);

  const [selectionColor, setSelectionColor] = useState<SelectionColor | null>(null);
  const applySelectionColor = useRef<((color: string) => boolean) | null>(null);
  const [formattingHost, setFormattingHost] = useState<HTMLDivElement | null>(null);
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null);
  const [versionDialogOpen, setVersionDialogOpen] = useState(false);
  const [versions, setVersions] = useState<EmailTemplateVersion[]>([]);
  const [versionName, setVersionName] = useState("");
  const [versionBusy, setVersionBusy] = useState(false);
  const [versionError, setVersionError] = useState("");

  const refreshVersions = async () => {
    if (!currentTemplate) return;
    setVersionDialogOpen(true);
    setVersionBusy(true);
    setVersionError("");
    setVersions([]);
    try {
      setVersions(await firebaseService.listTemplateVersions(currentTemplate.id));
    } catch {
      setVersionError("Could not load version history.");
    } finally {
      setVersionBusy(false);
    }
  };

  const saveVersion = async () => {
    if (!currentTemplate) return;
    setVersionBusy(true);
    setVersionError("");
    const editor = useEmailBuilderStore.getState();
    try {
      await firebaseService.saveTemplateVersion(currentTemplate.id, versionName.trim(), {
        components: editor.components,
        optionMode: editor.optionMode,
        optionSubMode: editor.optionSubMode,
        option2Components: editor.option2Components,
        option3Components: editor.option3Components,
        preheaderText: editor.preheaderText,
      });
      setVersionName("");
    } catch {
      setVersionError("Could not save this version.");
      setVersionBusy(false);
      return;
    }
    await refreshVersions();
  };

  const restoreVersion = (content: EmailTemplateVersionContent) => {
    const editor = useEmailBuilderStore.getState();
    editor.pushHistory();
    useEmailBuilderStore.setState({
      components: content.components,
      optionMode: content.optionMode ?? "single",
      optionSubMode: content.optionSubMode ?? "header-only",
      option2Components: content.option2Components ?? [],
      option3Components: content.option3Components ?? [],
      preheaderText: content.preheaderText ?? "",
      activeOption: 1,
      selectedComponent: null,
    });
    editor.checkForChanges();
    setVersionDialogOpen(false);
    toast.success("Version loaded into the draft");
  };

  // Run the builder initialization only ONCE per mount. The URL is rewritten
  // after mode selection (history.replaceState), which changes `searchParams`
  // and would otherwise re-run this effect and reset the chosen option mode.
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    const mode = searchParams.get("mode");
    const selectMode = searchParams.get("selectMode") === "true";
    const urlOptionMode = mode === "three" ? ("three" as const) : undefined;
    const urlOptionSubMode = searchParams.get("subMode") as
      | "header-only"
      | "completely-different"
      | null;
    if (selectMode && !isEdit) {
      setModeDialogOpen(true);
      setAwaitingModeSelection(true);
      if (!templateId) {
        markAsNewTemplate();
      }
    } else if (templateId) {
      loadTemplate(
        templateId,
        urlOptionMode
          ? {
              optionMode: urlOptionMode,
              optionSubMode: urlOptionSubMode || undefined,
            }
          : undefined,
      );
    } else {
      markAsNewTemplate();
    }

    const getCustomComponents = async () => {
      const customComponents = await firebaseService.getCustomComponents();
      if (customComponents) loadCustomComponents(customComponents);
    };

    if (templateId && !(selectMode && !isEdit)) {
      loadTemplateImages(templateId);
    }

    getCustomComponents();
  }, [templateId, searchParams, isEdit]);

  // console.log(selectedComponent, "selected component in builder");
  

  // Handle browser back button and navigation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasComponentChanges || hasUnsavedTemplate) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasComponentChanges, hasUnsavedTemplate]);

  // Global undo/redo shortcuts (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key?.toLowerCase();
      if (key === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if (key === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [undo, redo]);

const PLACEHOLDER_IMAGE = "/placeholder.svg?";

function replaceImagesInComponents(components: any[]): any[] {
  return components.map((comp) => {
    const newComp = { ...comp };

    // Handle standard image components and others with src
    if (
      (newComp.type === "image" ||
        newComp.type === "header-image" ) &&
      newComp.src
    ) {
      newComp.src = PLACEHOLDER_IMAGE;
    }

    // Handle CTA button images
    if (newComp.type === "cta-button" && newComp.imageSrc) {
      newComp.imageSrc = PLACEHOLDER_IMAGE;
    }

    // Handle footer tokens user photo
    if (
      newComp.type === "footer-tokens" &&
      newComp.footerTokens?.userPhoto
    ) {
      newComp.footerTokens = {
        ...newComp.footerTokens,
        userPhoto: PLACEHOLDER_IMAGE,
      };
    }

    // Recursively handle children
    if (Array.isArray(newComp.children) && newComp.children.length > 0) {
      newComp.children = replaceImagesInComponents(newComp.children);
    }

    return newComp;
  });
}

  const loadTemplate = async (
    id: string,
    optionOverrides?: {
      optionMode: "single" | "three";
      optionSubMode?: "header-only" | "completely-different";
    },
  ): Promise<void> => {
    setLoading(true);
    try {
      const template = await firebaseService.getTemplate(id);
      if (template) {
        const templateWithPlaceholders = isCopy && !keepImages
          ? {
              ...template,
              components: replaceImagesInComponents(template.components || []),
              option2Components: template.option2Components
                ? replaceImagesInComponents(template.option2Components)
                : undefined,
              option3Components: template.option3Components
                ? replaceImagesInComponents(template.option3Components)
                : undefined,
            }
          : template;

        if (isCopy) {
          startWorkingCopy(templateWithPlaceholders, optionOverrides);
        } else if (isEdit) {
          setCurrentTemplate(template);
          setOriginalTemplate(template);
          if (optionOverrides) {
            applyOptionConfiguration({
              mode: optionOverrides.optionMode,
              subMode: optionOverrides.optionSubMode,
            });
          }
        } else {
          startWorkingCopy(templateWithPlaceholders, optionOverrides);
        }

        if (!optionOverrides && (template.optionMode || "single") === "three") {
          ensureThreeOptions();
        }
      } else if (optionOverrides) {
        // Template could not be loaded — still apply the chosen configuration
        // so the editor doesn't get stuck in the wrong mode.
        applyOptionConfiguration({
          mode: optionOverrides.optionMode,
          subMode: optionOverrides.optionSubMode,
        });
      }
    } catch (error) {
      toast.error("Couldn’t load the email. Refresh the page to try again.", { id: "template-load" });
      if (optionOverrides) {
        // Even on failure, apply the chosen configuration so the editor
        // doesn't get stuck in the wrong mode (e.g. tabs never appearing).
        applyOptionConfiguration({
          mode: optionOverrides.optionMode,
          subMode: optionOverrides.optionSubMode,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleBackToDashboard = () => {
    const dashboardUrl = `/dashboard?brand=${selectedBrand}`;
    if (hasComponentChanges || hasUnsavedTemplate) {
      setPendingNavigation(dashboardUrl);
      setUnsavedDialog(true);
    } else {
      clearAll();
      router.push(dashboardUrl);
    }
  };

  const openModeDialog = () => {
    setModeDialogOpen(true);
  };

  const handleModeSelect = async (
    mode: "single" | "two" | "three",
    subMode?: "header-only" | "completely-different",
  ) => {
    const shouldLoadTemplateFirst = Boolean(templateId && awaitingModeSelection);
    setModeDialogOpen(false);
    setAwaitingModeSelection(false);

    const optionOverrides =
      mode === "three" || mode === "two"
        ? {
            optionMode: mode as "two" | "three",
            optionSubMode: subMode || ("header-only" as const),
          }
        : { optionMode: "single" as const };

    if (shouldLoadTemplateFirst && templateId) {
      await loadTemplate(templateId, optionOverrides as any);
      await loadTemplateImages(templateId);
    } else {
      applyOptionConfiguration({ mode, subMode });
    }

    const params = new URLSearchParams(window.location.search);
    params.delete("selectMode");
    if (mode === "three" || mode === "two") {
      params.set("mode", mode);
      if (subMode) {
        params.set("subMode", subMode);
      } else {
        params.delete("subMode");
      }
    } else {
      params.delete("mode");
      params.delete("subMode");
    }

    window.history.replaceState({}, "", `${window.location.pathname}?${params.toString()}`);

    // Force save template after mode selection
    setSaveTemplateDialog(true);
  };



  const handleUnsavedChangesAction = async (
    action: "save" | "discard" | "cancel"
  ) => {
    if (action === "cancel") {
      setUnsavedDialog(false);
      setPendingNavigation(null);
      return;
    }

    if (action === "save") {
      if (hasUnsavedTemplate || isWorkingCopy) {
        // Need to save as template first
        setUnsavedDialog(false);
        setSaveTemplateDialog(true);
        return;
      }

      if (hasComponentChanges && currentTemplate) {
        // Save component changes to existing template
        if (!(await handleSaveComponentChanges())) return;
        if (useEmailBuilderStore.getState().hasComponentChanges) {
          toast.warning("More changes were made during the save. Save again before leaving.");
          return;
        }
      }
    }

    // Navigate after saving or discarding
    if (pendingNavigation) {
      clearAll();
      router.push(pendingNavigation);
    }
    setUnsavedDialog(false);
    setPendingNavigation(null);
  };



  const handleSaveComponentChanges = async () => {
    const { currentTemplate } = useEmailBuilderStore.getState();
    if (!currentTemplate) return false;

    const {
      components, optionMode, optionSubMode, option2Components, option3Components, preheaderText,
    } = useEmailBuilderStore.getState();
    setSaving(true);
    try {
      const updatedTemplate = await firebaseService.updateTemplate(
        currentTemplate.id,
        {
          name: currentTemplate.name,
          description: currentTemplate.description,
          category: currentTemplate.category,
          brand: currentTemplate.brand,
          thumbnail: currentTemplate.thumbnail,
          html: currentTemplate.html,
          isUserCreated: currentTemplate.isUserCreated,
          components,
          optionMode,
          optionSubMode,
          option2Components,
          option3Components,
          preheaderText,
          updatedAt: new Date(),
        }
      );

      if (!updatedTemplate) throw new Error('Failed to save emailer');
      const editor = useEmailBuilderStore.getState();
      if (editor.currentTemplate?.id === currentTemplate.id) {
        useEmailBuilderStore.setState({
          currentTemplate: updatedTemplate,
          originalTemplate: updatedTemplate,
          originalComponents: components,
          originalOption2Components: option2Components,
          originalOption3Components: option3Components,
        });
        editor.checkForChanges();
      }

      if (isLocalDraftId(updatedTemplate.id)) {
        toast.info("Draft saved on this browser only.", { id: "draft-save" });
      } else if (currentTemplate.isUserCreated) {
        try {
          await firebaseService.saveTemplateVersion(currentTemplate.id, "Before draft save", {
            components: currentTemplate.components,
            optionMode: currentTemplate.optionMode,
            optionSubMode: currentTemplate.optionSubMode,
            option2Components: currentTemplate.option2Components,
            option3Components: currentTemplate.option3Components,
            preheaderText: currentTemplate.preheaderText,
          });
        } catch {
          toast.warning("Draft saved. The previous version could not be archived.");
        }
      }
      return true;
    } catch (error) {
      toast.error("Changes weren’t saved. Keep this tab open and try again.", { id: "draft-save" });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTemplate = async (
    name: string,
    description: string,
    category: string,
    brand: BrandId
  ) => {
    setSaving(true);
    try {
      const normalizedName = name.trim().toLowerCase();
      const existingTemplates = await firebaseService.getAllTemplates();
      const duplicate = existingTemplates.some((template) =>
        template.id !== currentTemplate?.id &&
        template.name.trim().toLowerCase() === normalizedName &&
        matchesBrand(template, brand)
      );

      if (duplicate) {
        toast.warning(`An emailer named "${name.trim()}" already exists for ${brand}. Please choose a different name.`);
        return;
      }

      let savedTemplate;
 
      if (isEdit && currentTemplate) {
        savedTemplate = await firebaseService.updateTemplate(
          currentTemplate.id,
          {
            name,
            description,
            category: category as any,
            brand,
            components,
            optionMode,
            optionSubMode,
            option2Components,
            option3Components,
            preheaderText,
          }
        );
      } else {
        savedTemplate = await firebaseService.createTemplate({
          name,
          description,
          category: category as any,
          brand,
          components,
          optionMode,
          optionSubMode,
          option2Components,
          option3Components,
          preheaderText,
          isUserCreated: true,
        });
      }

      if (!savedTemplate) throw new Error('Failed to save emailer');
      if (savedTemplate) {
        setCurrentTemplate(savedTemplate);
        setOriginalTemplate(savedTemplate);
        markComponentsSaved();
        setSavedTemplateId(savedTemplate.id);
        if (isLocalDraftId(savedTemplate.id)) toast.info("Draft saved on this browser only.", { id: "draft-save" });

        // Update URL to reflect saved template
        const newUrl = `/builder?template=${savedTemplate.id}&edit=true&brand=${brand}`;
        window.history.replaceState({}, "", newUrl);
      }

      setSaveTemplateDialog(false);
      // If there was pending navigation after save, execute it
      if (pendingNavigation) {
        clearAll();
        router.push(pendingNavigation);
        setPendingNavigation(null);
      } else if (createVsbAfterSave || searchParams.get("createVsb") === "true") {
        // Auto-navigate to VSB if user chose "Create VSB" at the start
        const id = savedTemplate?.id;
        setCreateVsbAfterSave(false);
        if (id) router.push(`/vsb/${id}`);
      }
      // Otherwise just stay in builder — no extra prompt
    } catch (error) {
      toast.error("Couldn’t save the template. Please try again.", { id: "template-save" });
    } finally {
      setSaving(false);
    }
  };

  const saveAsCustomComponent = async (name?: string) => {
    if (!selectedComponentData) return;
    const customComponent = {
      ...selectedComponentData,
      id: `custom-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      isCustom: true,
      name: name || selectedComponentData.name || `Custom ${selectedComponentData.type}`,
    };
    const saved = await addCustomComponent(customComponent, activeBrand);
    if (saved) {
      toast.success("Block saved to Saved Blocks");
    } else {
      toast.error("Failed to save block. Please try again.");
    }
  };

  function findComponentWithParentById(
  components: any[],
  targetId: string,
  parentId: string | null = null
): { component: any; parentId: string | null } | null {
  for (const comp of components) {
    if (!comp) continue; // Defensive check
    if (comp.id === targetId) {
      return { component: comp, parentId };
    }

    if (Array.isArray(comp.children)) {
      const found = findComponentWithParentById(comp.children, targetId, comp.id);
      if (found) return found;
    }
  }

  return null;
}


// Determine the currently active selected component and its parent
let activeSelectedId: string | null = selectedComponent;
let selectedComponentData: any = null;
let parentId: string | null = null;

if (activeSelectedId) {
  const activeComponentsArray = getActiveComponents();
  const found = findComponentWithParentById(activeComponentsArray, activeSelectedId);
  selectedComponentData = found?.component || null;
  parentId = found?.parentId || null;
} else {
  selectedComponentData = null;
  parentId = null;
}

  const isHeaderOnlyLocked =
    (optionMode === "three" || optionMode === "two") && optionSubMode === "header-only" && activeOption !== 1;

  const deleteTargetId = selectedComponentData?.id;
  const shortcutsBlocked = loading || previewMode || openPreview ||
    saveTemplateDialog || unsavedDialog || modeDialogOpen || copyToDialogOpen || versionDialogOpen;

  useEffect(() => {
    if (shortcutsBlocked || isHeaderOnlyLocked || (!deleteTargetId && !batchSelection.length)) return;
    const onDelete = (event: KeyboardEvent) => handleBuilderDelete(event, () => {
      if (batchSelection.length) editBatch("delete");
      else if (deleteTargetId) deleteComponent(deleteTargetId);
    });
    window.addEventListener("keydown", onDelete);
    return () => window.removeEventListener("keydown", onDelete);
  }, [shortcutsBlocked, isHeaderOnlyLocked, deleteTargetId, batchSelection, editBatch, deleteComponent]);

  useEffect(() => {
    const onSave = (event: KeyboardEvent) => handleBuilderSave(event,
      shortcutsBlocked || useEmailBuilderStore.getState().saving || renameInProgress.current,
      async () => {
        if (isRenaming) {
          await commitRename();
        } else {
          commitBuilderField();
        }
        const editor = useEmailBuilderStore.getState();
        if (editor.saving || editor.loading) return;
        if (!editor.currentTemplate || editor.isNewTemplate || editor.isWorkingCopy) {
          setSaveTemplateDialog(true);
        } else if (editor.hasComponentChanges) {
          const saved = await handleSaveComponentChanges();
          if (saved && !isLocalDraftId(editor.currentTemplate.id)) toast.success("Draft saved", { id: "draft-save" });
        } else if (!isRenaming) {
          toast.info("No unsaved changes", { id: "draft-save" });
        }
      });
    window.addEventListener("keydown", onSave, true);
    return () => window.removeEventListener("keydown", onSave, true);
  });

  if (loading) {
    return (
      <div className="h-full flex flex-col bg-gray-50 animate-pulse">
        {/* Header shimmer */}
        <div className="bg-white border-b border-gray-200 h-14 flex items-center px-5 gap-3">
          <div className="h-8 w-20 bg-gray-200 rounded-full" />
          <div className="h-4 w-px bg-gray-200" />
          <div className="h-4 w-40 bg-gray-200 rounded" />
          <div className="ml-auto flex items-center gap-2">
            <div className="h-8 w-16 bg-gray-200 rounded-full" />
            <div className="h-8 w-16 bg-gray-200 rounded-full" />
            <div className="h-8 w-24 bg-gray-100 rounded-full" />
            <div className="h-8 w-20 bg-[#BC2030]/20 rounded-full" />
          </div>
        </div>
        {/* Panel area shimmer */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left panel */}
          <div className="w-72 bg-white border-r border-gray-200 p-3 space-y-2">
            <div className="h-3 w-24 bg-gray-200 rounded mb-4" />
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-10 bg-gray-100 rounded-lg" style={{ opacity: 1 - i * 0.07 }} />
            ))}
          </div>
          {/* Canvas */}
          <div className="flex-1 bg-[#f0f2f5] flex items-start justify-center p-8">
            <div className="w-[600px] bg-white rounded-lg shadow-sm space-y-3 p-4">
              <div className="h-24 bg-gray-200 rounded" />
              <div className="h-6 w-3/4 bg-gray-200 rounded" />
              <div className="h-4 w-full bg-gray-100 rounded" />
              <div className="h-4 w-5/6 bg-gray-100 rounded" />
              <div className="h-32 bg-gray-200 rounded" />
              <div className="h-4 w-2/3 bg-gray-100 rounded" />
              <div className="h-10 w-32 bg-gray-200 rounded-full mx-auto" />
            </div>
          </div>
          {/* Right panel */}
          <div className="w-80 bg-white border-l border-gray-200 p-3 space-y-3">
            <div className="h-3 w-20 bg-gray-200 rounded mb-4" />
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i}>
                <div className="h-3 w-16 bg-gray-200 rounded mb-1" />
                <div className="h-8 bg-gray-100 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const getHeaderTitle = () => {
    if (isWorkingCopy && workingCopySource) {
      return `${workingCopySource.name} (Working Copy)`;
    }
    if (currentTemplate) return currentTemplate.name;
    return "Untitled Template";
  };

  const getHeaderSubtitle = () => {
    if (isWorkingCopy)
      return "Working on a copy - save to create your template";
    if (isEdit && currentTemplate) return "Editing existing template";
    if (isNewTemplate) return "Creating new template";
    return "Template builder";
  };

  const canSaveComponentChanges =
    currentTemplate && hasComponentChanges && !isWorkingCopy && !isNewTemplate;
  const needsTemplateSave = hasUnsavedTemplate || isWorkingCopy;

  return (
    <BuilderToolbarContext.Provider value={{ brand: activeBrand, sidebarFormatting: true, formatting: formattingHost, actions: actionsHost, applySelectionColor, selectionColor, setSelectionColor }}>
      <div className="h-full flex flex-col bg-gray-50">
        {/* Auto-save restore banner */}
        {/* Header - sticky */}
        <div className="bg-white border-b border-gray-200 shadow-sm px-4 py-0 flex items-center justify-between sticky top-0 z-30 h-12 gap-3">
          {/* Left: back + breadcrumb */}
          <div className="flex items-center gap-1.5 min-w-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleBackToDashboard}
              className="flex items-center gap-1 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-md h-7 px-2 text-xs shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </Button>

            <ChevronRight className="w-3.5 h-3.5 text-gray-300 shrink-0" />

            {/* Category breadcrumb */}
            <span className="text-xs text-gray-400 shrink-0 uppercase">
              {currentTemplate?.category || (selectedBrand === "elzonris" ? "Elzonris" : selectedBrand === "geron" ? "Geron" : selectedBrand === "idorsia" ? "Idorsia" : "Orserdu")}
            </span>

            <ChevronRight className="w-3.5 h-3.5 text-gray-300 shrink-0" />

            {/* Inline rename */}
            {isRenaming ? (
              <div className="flex items-center gap-1">
                <input
                  aria-label="Project name"
                  ref={renameInputRef}
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") cancelRename();
                  }}
                  onBlur={commitRename}
                  className="h-6 rounded border border-blue-400 bg-white px-2 text-xs font-medium text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-400 min-w-[140px] max-w-[260px]"
                  autoFocus
                />
                <button type="button" aria-label="Confirm project name" onClick={commitRename} className="text-green-600 hover:text-green-700 p-0.5"><Check className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Cancel project rename" onMouseDown={(event) => event.preventDefault()} onClick={cancelRename} className="text-gray-400 hover:text-gray-600 p-0.5"><X className="w-3.5 h-3.5" /></button>
              </div>
            ) : (
              <button
                onClick={startRename}
                className="group flex items-center gap-1.5 rounded px-1.5 py-0.5 hover:bg-gray-100 transition-colors min-w-0"
                title="Rename project"
              >
                <span className="text-xs font-semibold text-gray-800 truncate max-w-[200px]">
                  {currentTemplate?.name || workingCopySource?.name || "Untitled"}
                </span>
                <Pencil className="w-3 h-3 text-gray-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0" />
              </button>
            )}

            {/* Status badges */}
            <span role="status" className="shrink-0">
              {saving ? (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">Saving…</span>
              ) : (hasComponentChanges || hasUnsavedTemplate) && (
                <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-xs text-amber-800">Unsaved changes</span>
              )}
            </span>
            {isWorkingCopy && (
              <span className="text-[10px] bg-purple-50 text-purple-600 border border-purple-200 px-1.5 py-0.5 rounded-full font-medium shrink-0">Copy</span>
            )}
          </div>

          {/* Right: actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Button variant="ghost" size="sm" onClick={() => undo()} disabled={past.length === 0}
              aria-label="Undo" title="Undo (Ctrl+Z)" className="h-7 w-7 p-0 text-gray-500 hover:text-gray-800 disabled:opacity-30">
              <Undo2 className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => redo()} disabled={future.length === 0}
              aria-label="Redo" title="Redo (Ctrl+Shift+Z)" className="h-7 w-7 p-0 text-gray-500 hover:text-gray-800 disabled:opacity-30">
              <Redo2 className="w-3.5 h-3.5" />
            </Button>

            <div className="h-4 w-px bg-gray-200" />

            <Button variant="outline" size="sm"
              className="h-7 px-2.5 text-xs rounded-md flex items-center gap-1.5 text-gray-600"
              disabled={loading || saving}
              onClick={async () => {
                const id = currentTemplate?.id || savedTemplateId;
                if (!id || hasUnsavedTemplate || isWorkingCopy || isNewTemplate) {
                  setCreateVsbAfterSave(true); setSaveTemplateDialog(true); return;
                }
                if (hasComponentChanges && !(await handleSaveComponentChanges())) return;
                router.push(`/vsb/${id}`);
              }}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              VSB
            </Button>

            {hasComponentChanges && !isWorkingCopy && (
              <Button variant="ghost" size="sm" onClick={resetComponentChanges}
                className="h-7 px-2.5 text-xs rounded-md text-gray-500 hover:text-gray-800 flex items-center gap-1.5">
                <RotateCcw className="w-3 h-3" />
                Reset
              </Button>
            )}

            {currentTemplate?.isUserCreated && isEdit && !isWorkingCopy && (
              <Button variant="outline" size="sm" onClick={() => void refreshVersions()} title="Version history"
                aria-label="Version history" className="h-7 w-7 p-0">
                <HistoryIcon className="w-3.5 h-3.5" />
              </Button>
            )}

            {canSaveComponentChanges && (
              <Button variant="outline" size="sm" onClick={() => handleSaveComponentChanges()} disabled={saving}
                aria-keyshortcuts="Control+s Meta+s" title="Save draft (Ctrl+S or ⌘S)"
                className="h-7 px-2.5 text-xs rounded-md border-gray-300 flex items-center gap-1.5">
                {saving ? <><div className="animate-spin rounded-full h-3 w-3 border-b-2 border-gray-600" />Saving…</> : <><Save className="w-3 h-3" />Save Draft</>}
              </Button>
            )}

            {(!currentTemplate || isNewTemplate || isWorkingCopy) && <Button size="sm"
              aria-keyshortcuts="Control+s Meta+s" title="Save (Ctrl+S or ⌘S)"
              variant={needsTemplateSave ? "default" : "outline"}
              onClick={() => setSaveTemplateDialog(true)}
              className={`h-7 px-2.5 text-xs rounded-md flex items-center gap-1.5 ${
                needsTemplateSave ? "bg-[#BC2030] hover:bg-[#a01c29] text-white border-0" : "border-gray-300"
              }`}
            >
              <FileText className="w-3 h-3" />
              {currentTemplate && !isNewTemplate && !isWorkingCopy ? "Update" : "Save"}
            </Button>}

            <Button size="sm" variant="outline" onClick={() => setOpenPreview(true)}
              className="h-7 px-2.5 text-xs rounded-md border-gray-300 flex items-center gap-1.5">
              <Eye className="w-3 h-3" />
              Preview
            </Button>

            <ExportPanel
              components={components}
              canvasRef={canvasRef}
            />
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex overflow-hidden">

          {/* Components panel */}
          {!previewMode && (
            <aside aria-label="Component library" className="flex w-[260px] shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white">
              <div className="shrink-0 border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">Components</h2>
              </div>
              <ComponentPalette
                onAddComponent={addComponent}
                customComponents={customComponents}
                disabled={isHeaderOnlyLocked}
                selectedBrand={activeBrand}
                getSelectionInfo={() => {
                  return { components: getActiveComponents(), selectedComponent: activeSelectedId || selectedComponent }
                }}
                applyUpdates={(updates, parentId) => {
                  if (!activeSelectedId) return
                  updateComponent(activeSelectedId, updates, parentId)
                }}
              />
            </aside>
          )}

          {/* Canvas */}
          <div
            ref={canvasViewportRef}
            className={`flex-1 overflow-auto bg-[#f0f2f5] ${optionMode === "three" ? "pt-0" : ""} p-8 flex flex-col items-center`}
            onClick={(e) => {
              e.stopPropagation()
              setSelectedComponent(null)
              setBatchSelection([])
            }}>

            {currentTemplate && (
              <div className="w-full max-w-[600px] mb-3 flex items-center justify-between rounded-lg px-4 py-2 text-sm bg-white border border-gray-200">
                <span className="font-medium text-gray-700">{currentTemplate.name}</span>
              </div>
            )}

            {(optionMode === "two" || optionMode === "three") && (
              <div className="mb-5 w-full max-w-[600px] sticky top-0 z-20 pt-4 pb-3 bg-[#f0f2f5]">
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                  <Tabs value={String(activeOption)} onValueChange={(value) => setActiveOption(Number(value) as 1 | 2 | 3)}>
                    <TabsList aria-label="Email options" className="grid h-auto w-full grid-flow-col auto-cols-fr gap-1 rounded-none bg-slate-100 p-1.5">
                      {(optionMode === "two" ? [1, 2] : [1, 2, 3]).map(option => (
                        <TabsTrigger key={option} value={String(option)}
                          className="rounded-md px-3 py-2 data-[state=active]:bg-white data-[state=active]:text-[#BC2030] data-[state=active]:shadow-sm">
                          Option {option}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                  {/* Info row */}
                  <div className="flex items-center justify-between px-3 py-2 bg-gray-50">
                    <span className="text-[11px] text-gray-400 font-medium uppercase tracking-wide">
                      {optionSubMode === "header-only" ? "Header only different" : "Completely different"}
                    </span>
                    {optionSubMode === "completely-different" && (() => {
                      const { syncFooterFromOption1 } = useEmailBuilderStore.getState()
                      const FOOTER_TYPES = new Set(['email-footer','footer-with-Preferences','footer-links','footer-links(3)','footer-link-2','footer-link-3','orsedu-footer','footer-tokens'])
                      const opt2Missing = !option2Components.some((c: any) => FOOTER_TYPES.has(c.type))
                      const opt3Missing = optionMode === "three" && !option3Components.some((c: any) => FOOTER_TYPES.has(c.type))
                      if (!opt2Missing && !opt3Missing) return null
                      return (
                        <button
                          onClick={() => { syncFooterFromOption1(); toast.success("Footer copied to missing options") }}
                          className="text-[11px] text-[#BC2030] hover:underline font-medium"
                          title="Copy footer components from Option 1 into options that are missing them"
                        >
                          + Copy footer from Opt 1
                        </button>
                      )
                    })()}
                  </div>
                  {isHeaderOnlyLocked && (
                    <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border-t border-amber-100 text-xs text-amber-700">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      Body synced from Option 1 — only the header image can be edited here.
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex min-w-full w-max justify-center" data-builder-zoom-area
              onClickCapture={event => {
                if (!event.shiftKey || previewMode || isHeaderOnlyLocked || !(event.target instanceof Element)) return;
                const root = event.target.closest<HTMLElement>("[data-component-id][data-handler-id]");
                const id = root?.dataset.componentId;
                if (!id || (id === selectedComponent && event.target.closest("[contenteditable=true], [data-table-editor]"))) return;
                const tree = getActiveComponents();
                const item = findComponentWithParentById(tree, id);
                if (!item) return;
                event.preventDefault();
                event.stopPropagation();
                const ids = batchSelection.length ? batchSelection : selectedComponent ? [selectedComponent] : [];
                const siblings = ids.filter(key => findComponentWithParentById(tree, key)?.parentId === item.parentId);
                setBatchSelection(siblings.includes(id) ? siblings.filter(key => key !== id) : [...siblings, id]);
                setSelectedComponent(null);
              }}>
              <div className="w-[600px] shrink-0" style={{ zoom: canvasZoom / 100 }}>
                <EmailCanvas
                  ref={canvasRef}
                  components={getActiveComponents()}
                  selectedComponent={selectedComponent}
                  batchSelection={batchSelection}
                  onDropSelection={(ids, index) => useEmailBuilderStore.getState().editComponentSelection(ids, { index })}
                  onSelectComponent={(id) => {
                    if ((optionMode === "three" || optionMode === "two") && optionSubMode === "header-only" && activeOption !== 1) {
                       // Check if it's a header-image component
                       const comp = findComponentWithParentById(getActiveComponents(), id || "");
                       if (comp && comp.component.type !== "header-image") {
                          return; // Block selection of non-header elements in Option 2/3 header-only mode
                       }
                    }
                    setBatchSelection([])
                    setSelectedComponent(id)
                  }}
                  onUpdateComponent={updateComponent}
                  onDeleteComponent={deleteComponent}
                  onMoveComponent={moveComponent}
                  previewMode={previewMode}
                  duplicateComponent={duplicateComponent}
                  addComponent={addComponent}
                  isLockedMode={isHeaderOnlyLocked}
                  showCopyToOption={
                    (optionMode === "three" || optionMode === "two") && optionSubMode === "completely-different" && !!selectedComponent
                  }
                  onCopyToOptions={
                    (optionMode === "three" || optionMode === "two") && optionSubMode === "completely-different" && selectedComponent
                      ? () => {
                          setCopyToTargets([]);
                          setCopyToDialogOpen(true);
                        }
                      : undefined
                  }
                />
              </div>
            </div>
          </div>

          {/* Right Panel: Properties */}
          {!previewMode && (
            <aside aria-label="Properties" className="eb-properties flex w-[304px] shrink-0 flex-col overflow-hidden border-l border-slate-200 bg-slate-50">
              <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">Properties</h2>
              </div>

              <div className="flex shrink-0 flex-col gap-2 border-b border-slate-200 bg-white px-3 py-2">
                {batchSelection.length > 0 && (
                  <div role="group" aria-label="Selected components" className="flex items-center gap-1 rounded-md border px-2 text-xs">
                    <span className="mr-auto">{batchSelection.length} selected</span>
                    <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Move selection up" onClick={() => editBatch("up")}><ArrowUp className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Move selection down" onClick={() => editBatch("down")}><ArrowDown className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600" aria-label="Delete selection" aria-keyshortcuts="Delete" title="Delete selection (Delete)" onClick={() => editBatch("delete")}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                )}
                <div role="group" aria-label="Canvas zoom controls" className="flex items-center justify-between gap-2 px-1">
                  <label htmlFor="canvas-zoom" className="text-xs font-medium text-slate-600">Canvas zoom</label>
                  <div className="flex items-center rounded-md border border-slate-200 bg-white">
                    <Button type="button" size="icon" variant="ghost" aria-label="Zoom out" title="Zoom out"
                      className="h-7 w-7 rounded-r-none" disabled={zoomIndex === 0}
                      onClick={() => setCanvasZoom(zoomLevels[zoomIndex - 1])}>
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <select id="canvas-zoom" className="h-7 min-w-[70px] border-x border-slate-200 bg-white px-1 text-xs tabular-nums focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
                      value={canvasZoom} onChange={event => setCanvasZoom(Number(event.currentTarget.value))}>
                      {zoomLevels.map(value => <option key={value} value={value}>{value}%</option>)}
                    </select>
                    <Button type="button" size="icon" variant="ghost" aria-label="Zoom in" title="Zoom in"
                      className="h-7 w-7 rounded-l-none" disabled={zoomIndex === zoomLevels.length - 1}
                      onClick={() => setCanvasZoom(zoomLevels[zoomIndex + 1])}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>

              <div ref={setActionsHost} className="shrink-0 border-b border-slate-200 bg-white px-3 py-2 empty:hidden" />
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  {!["text", "elzonris-trademark-info", "bullet-list", "elzonris-results", "elzonris-comparison", "elzonris-table"].includes(selectedComponentData?.type ?? "") && (
                    <div ref={setFormattingHost} className="px-3 pt-3 empty:hidden" />
                  )}
                  {selectedComponent ? (
                    <div className="p-3">
                      <PropertiesPanel
                        key={activeSelectedId}
                        component={selectedComponentData}
                        formattingRef={setFormattingHost}
                        onDeleteComponent={deleteComponent}
                        onUpdateComponent={(updates) => {
                          if (!activeSelectedId) return;
                          updateComponent(activeSelectedId, updates, parentId);
                        }}
                        onSaveAsCustom={(name) => saveAsCustomComponent(name)}
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                      <div className="w-10 h-10 rounded-full bg-gray-50 ring-1 ring-gray-200 flex items-center justify-center">
                        <FileText className="w-4 h-4 text-gray-400" />
                      </div>
                      <p className="text-xs text-gray-400">Select a component to edit its properties</p>
                    </div>
                  )}
                </div>

            </aside>
          )}
        </div>
      </div>

      {/* Save Template Dialog */}
      <SaveTemplateDialog
        open={saveTemplateDialog}
        onClose={() => {
          setSaveTemplateDialog(false);
          setCreateVsbAfterSave(false);
        }}
        onSave={handleSaveTemplate}
        initialName={
          isWorkingCopy && urlTemplateName
            ? `${urlTemplateName} (Copy)`
            : currentTemplate?.name || workingCopySource?.name || ""
        }
        initialDescription={
          currentTemplate?.description || workingCopySource?.description || ""
        }
        initialCategory={
          currentTemplate?.category || workingCopySource?.category || "other"
        }
        initialBrand={
          (currentTemplate?.brand || workingCopySource?.brand || selectedBrand) as any
        }
        isEditing={isEdit && !!currentTemplate}
      />

      {/* Unsaved Changes Dialog */}
      <UnsavedChangesDialog
        open={unsavedDialog}
        onAction={handleUnsavedChangesAction}
        templateName={
          currentTemplate?.name ||
          workingCopySource?.name ||
          "Untitled Template"
        }
        hasComponentChanges={hasComponentChanges}
        hasUnsavedTemplate={hasUnsavedTemplate}
      />

      <EditorModeDialog
        open={modeDialogOpen}
        onOpenChange={setModeDialogOpen}
        onSelectMode={handleModeSelect}
      />

      <Dialog open={versionDialogOpen} onOpenChange={open => { if (!versionBusy) setVersionDialogOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Version history</DialogTitle>
            <DialogDescription>Draft saves archive the previous saved version. You can also name a snapshot of the current draft. Loading a version puts it back in your draft for review.</DialogDescription>
          </DialogHeader>
          <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void saveVersion(); }}>
            <input aria-label="Version name" className="flex-1 rounded-md border px-3 text-sm" required maxLength={100}
              value={versionName} onChange={event => setVersionName(event.target.value)} />
            <Button type="submit" disabled={versionBusy || !versionName.trim()}>Save version</Button>
          </form>
          {versionError && <p role="alert" className="text-sm text-red-600">{versionError}</p>}
          <div className="space-y-2 overflow-auto max-h-64">
            {versionBusy && <p className="text-sm text-gray-500" role="status">Loading versions…</p>}
            {!versionBusy && !versionError && versions.length === 0 && <p className="text-sm text-gray-500">No saved versions yet.</p>}
            {versions.map(version => (
              <div key={version.id} className="flex items-center justify-between gap-2 rounded-md border p-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{version.name}</p>
                  <p className="text-xs text-gray-500">{version.savedAt?.toLocaleString()}</p>
                </div>
                <Button type="button" variant="outline" size="sm" disabled={versionBusy} onClick={() => restoreVersion(version.content)}>
                  Load into draft
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Email Preview Modal */}
      <EmailPreviewModal
        components={components}
        open={openPreview}
        onOpenChange={setOpenPreview}

      />

      {/* Copy Component To Dialog */}
      <Dialog open={copyToDialogOpen} onOpenChange={setCopyToDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Copy selected component to…</DialogTitle>
            <DialogDescription>
              Select which option(s) should receive a copy of the selected component ({selectedComponentData?.type || "component"}).
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-2">
            {(optionMode === "two" ? [1, 2] as const : [1, 2, 3] as const).filter((o) => o !== activeOption).map((opt) => (
              <label key={opt} className="flex items-center gap-3 cursor-pointer rounded-md border p-3 hover:bg-gray-50">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300 text-blue-600"
                  checked={copyToTargets.includes(opt)}
                  onChange={(e) => setCopyToTargets((prev) => {
                    const next: (1 | 2 | 3)[] = e.target.checked
                      ? [...prev, opt]
                      : prev.filter((target) => target !== opt);
                    return next;
                  })}
                />
                <span className="text-sm font-medium text-gray-800">Option {opt}</span>
              </label>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCopyToDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={copyToTargets.length === 0}
              onClick={() => {
                if (!selectedComponentData) return;
                // Copy to the SAME position in the target option(s)
                const sourceIndex = getActiveComponents().findIndex((c) => c.id === activeSelectedId);
                const insertIndex = sourceIndex >= 0 ? sourceIndex : undefined;
                copyToTargets.forEach((opt) => {
                  addComponentToOption(selectedComponentData, opt, insertIndex);
                });
                setCopyToDialogOpen(false);
                setCopyToTargets([]);
                toast.success(
                  `Component copied to Option${copyToTargets.length > 1 ? "s" : ""} ${copyToTargets.join(" & ")}`
                );
              }}
            >
              Apply Copy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </BuilderToolbarContext.Provider>
  );
}
