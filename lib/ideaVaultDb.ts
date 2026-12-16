import {
  BackupBundleV2,
  DocumentSection,
  DocumentTemplate,
  IdeaImage,
  IdeaItem,
  IdeaLegacyDoc,
  StructuredDocument,
} from '../types';
import { BUILT_IN_DOCUMENT_TEMPLATES } from '../data/documentTemplates';

const DB_NAME = 'IdeaVaultDB';
const DB_VERSION = 2;

const STORE_IDEAS = 'ideas';
const STORE_DOCUMENTS = 'documents';
const STORE_TEMPLATES = 'templates';

export type ImportConflictStrategy = 'copy' | 'overwrite' | 'skip';

export interface ParsedBackupPreview {
  sourceVersion: 1 | 2;
  ideas: IdeaItem[];
  documents: StructuredDocument[];
  templates: DocumentTemplate[];
  rawCountLabel: string;
}

export interface DocReviewResult {
  summary: string;
  strengths: string[];
  gaps: {
    sectionTitle: string;
    issue: string;
    recommendation: string;
  }[];
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function slugify(text: string): string {
  return (text || 'artifact')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'artifact';
}

export function safeExternalUrl(url: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

class IdeaVaultDatabase {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private seeded = false;

  public async open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable in this browser environment.'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Preserve existing v1 ideas store additively
        if (!db.objectStoreNames.contains(STORE_IDEAS)) {
          const ideaStore = db.createObjectStore(STORE_IDEAS, { keyPath: 'id' });
          ideaStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          ideaStore.createIndex('category', 'category', { unique: false });
        }

        // Additive v2 stores
        if (!db.objectStoreNames.contains(STORE_DOCUMENTS)) {
          const docStore = db.createObjectStore(STORE_DOCUMENTS, { keyPath: 'id' });
          docStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          docStore.createIndex('type', 'type', { unique: false });
          docStore.createIndex('status', 'status', { unique: false });
          docStore.createIndex('templateId', 'templateId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
          const tplStore = db.createObjectStore(STORE_TEMPLATES, { keyPath: 'id' });
          tplStore.createIndex('category', 'category', { unique: false });
          tplStore.createIndex('updatedAt', 'updatedAt', { unique: false });
          tplStore.createIndex('isBuiltIn', 'isBuiltIn', { unique: false });
        }
      };

      request.onblocked = () => {
        console.warn('[IdeaVaultDB] Upgrade blocked by another open tab.');
      };

      request.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = (event) => {
        this.dbPromise = null;
        reject((event.target as IDBOpenDBRequest).error || new Error('Failed to open IdeaVaultDB.'));
      };
    });

    const db = await this.dbPromise;
    if (!this.seeded) {
      await this.seedBuiltInTemplates(db);
      this.seeded = true;
    }
    return db;
  }

  private async seedBuiltInTemplates(db: IDBDatabase): Promise<void> {
    const existingIds = await new Promise<Set<string>>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readonly');
      const store = tx.objectStore(STORE_TEMPLATES);
      const req = store.getAllKeys();
      req.onsuccess = () => resolve(new Set((req.result || []).map(String)));
      req.onerror = () => reject(req.error);
    });

    const missing = BUILT_IN_DOCUMENT_TEMPLATES.filter((t) => !existingIds.has(t.id));
    if (missing.length === 0) return;

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
      const store = tx.objectStore(STORE_TEMPLATES);
      for (const tpl of missing) {
        store.put(JSON.parse(JSON.stringify(tpl)));
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  public async getById<T>(storeName: string, id: string): Promise<T | undefined> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  public async put<T>(storeName: string, item: T): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(item);
      req.onsuccess = () => resolve(item);
      req.onerror = () => reject(req.error);
    });
  }

  public async delete(storeName: string, id: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  public async bulkDelete(storeName: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      ids.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async clearStore(storeName: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
}

export const ideaVaultDb = new IdeaVaultDatabase();

// Per-document serialized write queue to prevent out-of-order saves
const saveQueues = new Map<string, Promise<unknown>>();
function enqueueDocSave<T>(docId: string, op: () => Promise<T>): Promise<T> {
  const previous = saveQueues.get(docId) || Promise.resolve();
  const next = previous.catch(() => undefined).then(op);
  saveQueues.set(docId, next);
  return next.finally(() => {
    if (saveQueues.get(docId) === next) {
      saveQueues.delete(docId);
    }
  });
}

export function normalizeIdea(raw: Partial<IdeaItem>): IdeaItem {
  const now = Date.now();
  return {
    ...raw,
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId('idea'),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Untitled Idea',
    status: typeof raw.status === 'string' && raw.status ? raw.status : 'Spark',
    category: typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim() : 'General',
    shortDescription: typeof raw.shortDescription === 'string' ? raw.shortDescription : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t): t is string => typeof t === 'string') : [],
    githubUrl: typeof raw.githubUrl === 'string' ? raw.githubUrl : '',
    demoUrl: typeof raw.demoUrl === 'string' ? raw.demoUrl : '',
    customLinks: Array.isArray(raw.customLinks) ? raw.customLinks : [],
    images: Array.isArray(raw.images) ? raw.images : [],
    docs: Array.isArray(raw.docs) ? raw.docs : [],
    linkedPipelineIds: Array.isArray(raw.linkedPipelineIds) ? raw.linkedPipelineIds : [],
    linkedWorksetIds: Array.isArray(raw.linkedWorksetIds) ? raw.linkedWorksetIds : [],
    linkedDocumentIds: Array.isArray(raw.linkedDocumentIds) ? raw.linkedDocumentIds : [],
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

export const IdeaService = {
  async getAll(): Promise<IdeaItem[]> {
    const items = await ideaVaultDb.getAll<IdeaItem>(STORE_IDEAS);
    return items.map(normalizeIdea).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  },

  async getById(id: string): Promise<IdeaItem | undefined> {
    const item = await ideaVaultDb.getById<IdeaItem>(STORE_IDEAS, id);
    return item ? normalizeIdea(item) : undefined;
  },

  async save(idea: Partial<IdeaItem>): Promise<IdeaItem> {
    const now = Date.now();
    const existing = idea.id ? await this.getById(idea.id) : undefined;
    const normalized = normalizeIdea({
      ...existing,
      ...idea,
      createdAt: existing?.createdAt || idea.createdAt || now,
      updatedAt: now,
    });
    return ideaVaultDb.put(STORE_IDEAS, normalized);
  },

  async delete(id: string): Promise<void> {
    return ideaVaultDb.delete(STORE_IDEAS, id);
  },

  async bulkDelete(ids: string[]): Promise<void> {
    return ideaVaultDb.bulkDelete(STORE_IDEAS, ids);
  },

  async restoreBatch(items: IdeaItem[]): Promise<void> {
    for (const item of items) {
      await ideaVaultDb.put(STORE_IDEAS, normalizeIdea(item));
    }
  },

  async clearAll(): Promise<void> {
    return ideaVaultDb.clearStore(STORE_IDEAS);
  },

  async compressImageFile(file: File, maxDimension = 1280, quality = 0.82): Promise<IdeaImage> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => reject(new Error(`Unable to decode image ${file.name}`));
        img.src = String(e.target?.result || '');
      };
      reader.onerror = () => reject(new Error(`Unable to read file ${file.name}`));
      reader.readAsDataURL(file);
    });

    return {
      id: generateId('img'),
      name: file.name,
      dataUrl,
    };
  },
};

export const TemplateService = {
  async getAll(): Promise<DocumentTemplate[]> {
    const items = await ideaVaultDb.getAll<DocumentTemplate>(STORE_TEMPLATES);
    return items.sort((a, b) => {
      if (a.isBuiltIn !== b.isBuiltIn) return a.isBuiltIn ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  },

  async getById(id: string): Promise<DocumentTemplate | undefined> {
    return ideaVaultDb.getById<DocumentTemplate>(STORE_TEMPLATES, id);
  },

  async saveCustom(template: Partial<DocumentTemplate>): Promise<DocumentTemplate> {
    const now = new Date().toISOString();
    const existing = template.id ? await this.getById(template.id) : undefined;
    const isBuiltIn = existing?.isBuiltIn ? true : Boolean(template.isBuiltIn && existing);
    const id = existing && !existing.isBuiltIn ? existing.id : generateId('tpl');
    const cleanSections = (template.sections || existing?.sections || []).map((s, idx) => ({
      ...s,
      id: s.id || generateId('sec'),
      order: idx,
    }));

    const record: DocumentTemplate = {
      id,
      schemaVersion: 1,
      version: (existing?.version || 0) + 1,
      name: (template.name || 'Custom Template').trim(),
      category: template.category || 'engineering',
      description: template.description || '',
      isBuiltIn: false,
      sections: cleanSections,
      createdAt: existing && !isBuiltIn ? existing.createdAt : now,
      updatedAt: now,
    };

    return ideaVaultDb.put(STORE_TEMPLATES, record);
  },

  async duplicate(sourceId: string, newName?: string): Promise<DocumentTemplate> {
    const source = await this.getById(sourceId);
    if (!source) throw new Error('Source template not found.');
    const now = new Date().toISOString();
    const clone: DocumentTemplate = {
      ...JSON.parse(JSON.stringify(source)),
      id: generateId('tpl'),
      name: newName?.trim() || `${source.name} (Copy)`,
      isBuiltIn: false,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    return ideaVaultDb.put(STORE_TEMPLATES, clone);
  },

  async deleteCustom(id: string): Promise<void> {
    const existing = await this.getById(id);
    if (!existing) return;
    if (existing.isBuiltIn) {
      throw new Error('Built-in templates cannot be deleted. Duplicate to customize instead.');
    }
    return ideaVaultDb.delete(STORE_TEMPLATES, id);
  },
};

export function normalizeDocument(raw: Partial<StructuredDocument>): StructuredDocument {
  const now = new Date().toISOString();
  const sections: DocumentSection[] = Array.isArray(raw.sections)
    ? [...raw.sections]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((s, idx) => ({
          id: s.id || generateId('sec'),
          title: s.title || `Section ${idx + 1}`,
          description: s.description || '',
          guidance: s.guidance || '',
          required: Boolean(s.required),
          enabled: s.enabled !== false,
          order: idx,
          content: typeof s.content === 'string' ? s.content : '',
          isCustom: Boolean(s.isCustom),
        }))
    : [];

  return {
    ...raw,
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId('doc'),
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled Document',
    type: typeof raw.type === 'string' && raw.type ? raw.type : 'technical-paper',
    status: raw.status || 'draft',
    templateId: typeof raw.templateId === 'string' ? raw.templateId : 'technical-paper',
    templateVersion: typeof raw.templateVersion === 'number' ? raw.templateVersion : 1,
    templateSnapshot: raw.templateSnapshot || { name: 'Custom', sections: [] },
    metadata: {
      summary: raw.metadata?.summary || '',
      author: raw.metadata?.author || '',
      createdFor: raw.metadata?.createdFor || '',
      tags: Array.isArray(raw.metadata?.tags) ? raw.metadata.tags : [],
      reviewers: Array.isArray(raw.metadata?.reviewers) ? raw.metadata.reviewers : [],
      references: Array.isArray(raw.metadata?.references) ? raw.metadata.references : [],
    },
    sections,
    relationships: {
      ideaIds: Array.isArray(raw.relationships?.ideaIds) ? raw.relationships.ideaIds : [],
      documentIds: Array.isArray(raw.relationships?.documentIds) ? raw.relationships.documentIds : [],
      pipelineIds: Array.isArray(raw.relationships?.pipelineIds) ? raw.relationships.pipelineIds : [],
    },
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
  };
}

export const DocumentService = {
  async getAll(): Promise<StructuredDocument[]> {
    const docs = await ideaVaultDb.getAll<StructuredDocument>(STORE_DOCUMENTS);
    return docs.map(normalizeDocument).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getById(id: string): Promise<StructuredDocument | undefined> {
    const doc = await ideaVaultDb.getById<StructuredDocument>(STORE_DOCUMENTS, id);
    return doc ? normalizeDocument(doc) : undefined;
  },

  async createFromTemplate(options: {
    template: DocumentTemplate;
    title: string;
    ideaIds?: string[];
    pipelineIds?: string[];
    enabledSectionIds?: string[];
    initialContentBySection?: Record<string, string>;
  }): Promise<StructuredDocument> {
    const now = new Date().toISOString();
    const { template, title, ideaIds = [], pipelineIds = [], enabledSectionIds, initialContentBySection = {} } = options;

    const snapshotSections = JSON.parse(JSON.stringify(template.sections));
    const sections: DocumentSection[] = [...template.sections]
      .sort((a, b) => a.order - b.order)
      .map((s, idx) => ({
        id: s.id,
        title: s.title,
        description: s.description,
        guidance: s.guidance,
        required: s.required,
        enabled: s.required
          ? true
          : enabledSectionIds
          ? enabledSectionIds.includes(s.id)
          : s.enabledByDefault,
        order: idx,
        content: initialContentBySection[s.id] || '',
      }));

    const doc: StructuredDocument = normalizeDocument({
      id: generateId('doc'),
      schemaVersion: 1,
      title: title.trim() || `${template.name} Draft`,
      type: template.id,
      status: 'draft',
      templateId: template.id,
      templateVersion: template.version,
      templateSnapshot: {
        name: template.name,
        sections: snapshotSections,
      },
      metadata: {
        summary: '',
        author: '',
        createdFor: '',
        tags: [],
        reviewers: [],
        references: [],
      },
      sections,
      relationships: {
        ideaIds,
        documentIds: [],
        pipelineIds,
      },
      createdAt: now,
      updatedAt: now,
    });

    await ideaVaultDb.put(STORE_DOCUMENTS, doc);

    // Link back on any associated idea records
    for (const ideaId of ideaIds) {
      const idea = await IdeaService.getById(ideaId);
      if (idea) {
        const linkedDocumentIds = Array.from(new Set([...(idea.linkedDocumentIds || []), doc.id]));
        await IdeaService.save({ ...idea, linkedDocumentIds });
      }
    }

    return doc;
  },

  async createFromLegacyDoc(idea: IdeaItem, legacyDoc: IdeaLegacyDoc): Promise<StructuredDocument> {
    const now = new Date().toISOString();
    const doc = normalizeDocument({
      id: generateId('doc'),
      schemaVersion: 1,
      title: legacyDoc.title || `${idea.name} Spec`,
      type: 'legacy-import',
      status: 'draft',
      templateId: 'legacy-note',
      templateVersion: 1,
      templateSnapshot: {
        name: 'Standalone Copy (Legacy Spec)',
        sections: [
          {
            id: 'content',
            title: 'Content',
            description: 'Converted from legacy project technical document attachment.',
            guidance: 'Refine, split into sections, or expand this document without altering the original project attachment.',
            required: true,
            enabledByDefault: true,
            order: 0,
          },
        ],
      },
      sections: [
        {
          id: 'content',
          title: 'Content',
          description: 'Converted from legacy project technical document attachment.',
          guidance: 'Refine, split into sections, or expand this document without altering the original project attachment.',
          required: true,
          enabled: true,
          order: 0,
          content: legacyDoc.content || '',
        },
      ],
      relationships: {
        ideaIds: [idea.id],
        documentIds: [],
        pipelineIds: [],
      },
      createdAt: now,
      updatedAt: now,
    });

    await ideaVaultDb.put(STORE_DOCUMENTS, doc);
    const linkedDocumentIds = Array.from(new Set([...(idea.linkedDocumentIds || []), doc.id]));
    await IdeaService.save({ ...idea, linkedDocumentIds });
    return doc;
  },

  async duplicate(id: string): Promise<StructuredDocument> {
    const source = await this.getById(id);
    if (!source) throw new Error('Document not found.');
    const now = new Date().toISOString();
    const copy: StructuredDocument = normalizeDocument({
      ...JSON.parse(JSON.stringify(source)),
      id: generateId('doc'),
      title: `${source.title} (Copy)`,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    });
    return ideaVaultDb.put(STORE_DOCUMENTS, copy);
  },

  save(doc: StructuredDocument): Promise<StructuredDocument> {
    return enqueueDocSave(doc.id, async () => {
      const updated = normalizeDocument({
        ...doc,
        updatedAt: new Date().toISOString(),
      });
      return ideaVaultDb.put(STORE_DOCUMENTS, updated);
    });
  },

  async delete(id: string): Promise<void> {
    return ideaVaultDb.delete(STORE_DOCUMENTS, id);
  },

  assembleMarkdown(doc: StructuredDocument, includeFrontMatter = true): string {
    const enabledSections = [...doc.sections]
      .filter((s) => s.enabled)
      .sort((a, b) => a.order - b.order);

    const parts: string[] = [];

    if (includeFrontMatter) {
      parts.push(
        [
          '---',
          `title: "${doc.title.replace(/"/g, '\\"')}"`,
          `type: "${doc.type}"`,
          `status: "${doc.status}"`,
          `created: "${doc.createdAt}"`,
          `updated: "${doc.updatedAt}"`,
          doc.metadata.tags.length > 0 ? `tags: [${doc.metadata.tags.map((t) => `"${t}"`).join(', ')}]` : '',
          '---',
          '',
        ]
          .filter((line) => line !== '')
          .join('\n')
      );
    } else {
      parts.push(`# ${doc.title}\n`);
    }

    if (doc.metadata.summary?.trim()) {
      parts.push(`> ${doc.metadata.summary.trim()}\n`);
    }

    for (const sec of enabledSections) {
      parts.push(`## ${sec.title}\n`);
      const body = sec.content?.trim();
      parts.push(body ? `${body}\n` : '_Section pending._\n');
    }

    return parts.join('\n').trim() + '\n';
  },
};

export function triggerFileDownload(content: string, filename: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const BackupService = {
  exportIdeasV1(ideas: IdeaItem[], filenamePrefix = 'ideavault-backup') {
    const payload = {
      app: 'IdeaVault',
      version: 1,
      exportedAt: new Date().toISOString(),
      count: ideas.length,
      ideas,
    };
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `${filenamePrefix}-${ideas.length}-${dateStr}.json`
    );
  },

  async exportAllV2(): Promise<BackupBundleV2> {
    const [ideas, documents, templates] = await Promise.all([
      IdeaService.getAll(),
      DocumentService.getAll(),
      TemplateService.getAll(),
    ]);
    const bundle: BackupBundleV2 = {
      app: 'IdeaVault',
      backupVersion: 2,
      exportedAt: new Date().toISOString(),
      ideas,
      documents,
      templates: templates.filter((t) => !t.isBuiltIn),
    };
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerFileDownload(JSON.stringify(bundle, null, 2), `ideavault-v2-backup-${dateStr}.json`);
    return bundle;
  },

  parseBackupJson(rawText: string): ParsedBackupPreview {
    const parsed = JSON.parse(rawText);

    // v2 envelope
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.backupVersion === 2) {
      const ideas = Array.isArray(parsed.ideas)
        ? parsed.ideas.filter((i: any) => i && typeof i.name === 'string').map(normalizeIdea)
        : [];
      const documents = Array.isArray(parsed.documents)
        ? parsed.documents.filter((d: any) => d && typeof d.title === 'string').map(normalizeDocument)
        : [];
      const templates = Array.isArray(parsed.templates)
        ? parsed.templates.filter((t: any) => t && typeof t.name === 'string' && Array.isArray(t.sections))
        : [];
      return {
        sourceVersion: 2,
        ideas,
        documents,
        templates,
        rawCountLabel: `${ideas.length} projects, ${documents.length} documents, ${templates.length} custom templates`,
      };
    }

    // v1 formats: array of ideas, { ideas: [...] }, or single idea object
    let extracted: any[] = [];
    if (Array.isArray(parsed)) {
      extracted = parsed;
    } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.ideas)) {
      extracted = parsed.ideas;
    } else if (parsed && typeof parsed === 'object' && typeof parsed.name === 'string') {
      extracted = [parsed];
    }

    const ideas = extracted
      .filter((item) => item && typeof item === 'object' && typeof item.name === 'string' && item.name.trim().length > 0)
      .map(normalizeIdea);

    if (ideas.length === 0) {
      throw new Error('No valid IdeaVault v1 or v2 records found in the selected JSON file.');
    }

    return {
      sourceVersion: 1,
      ideas,
      documents: [],
      templates: [],
      rawCountLabel: `${ideas.length} ${ideas.length === 1 ? 'project/idea' : 'projects/ideas'} (IdeaVault v1)`,
    };
  },

  async applyImport(
    preview: ParsedBackupPreview,
    strategy: ImportConflictStrategy
  ): Promise<{ ideasImported: number; documentsImported: number; templatesImported: number }> {
    const [existingIdeas, existingDocs, existingTemplates] = await Promise.all([
      IdeaService.getAll(),
      DocumentService.getAll(),
      TemplateService.getAll(),
    ]);

    const existingIdeaIds = new Set(existingIdeas.map((i) => i.id));
    const existingDocIds = new Set(existingDocs.map((d) => d.id));
    const existingTplIds = new Set(existingTemplates.map((t) => t.id));

    const idRemap = new Map<string, string>();
    let ideasImported = 0;
    let documentsImported = 0;
    let templatesImported = 0;

    for (const tpl of preview.templates) {
      if (tpl.isBuiltIn) continue;
      if (strategy === 'copy') {
        const nextId = generateId('tpl');
        idRemap.set(tpl.id, nextId);
        await ideaVaultDb.put(STORE_TEMPLATES, { ...tpl, id: nextId, isBuiltIn: false });
        templatesImported++;
      } else if (strategy === 'overwrite') {
        await ideaVaultDb.put(STORE_TEMPLATES, { ...tpl, isBuiltIn: false });
        templatesImported++;
      } else if (!existingTplIds.has(tpl.id)) {
        await ideaVaultDb.put(STORE_TEMPLATES, { ...tpl, isBuiltIn: false });
        templatesImported++;
      }
    }

    for (const idea of preview.ideas) {
      if (strategy === 'copy') {
        const nextId = generateId('idea');
        idRemap.set(idea.id, nextId);
        await ideaVaultDb.put(STORE_IDEAS, { ...idea, id: nextId });
        ideasImported++;
      } else if (strategy === 'overwrite') {
        await ideaVaultDb.put(STORE_IDEAS, idea);
        ideasImported++;
      } else if (!existingIdeaIds.has(idea.id)) {
        await ideaVaultDb.put(STORE_IDEAS, idea);
        ideasImported++;
      }
    }

    for (const doc of preview.documents) {
      if (strategy === 'copy') {
        const nextId = generateId('doc');
        const remappedIdeaIds = doc.relationships.ideaIds.map((id) => idRemap.get(id) || id);
        await ideaVaultDb.put(STORE_DOCUMENTS, {
          ...doc,
          id: nextId,
          relationships: { ...doc.relationships, ideaIds: remappedIdeaIds },
        });
        documentsImported++;
      } else if (strategy === 'overwrite') {
        await ideaVaultDb.put(STORE_DOCUMENTS, doc);
        documentsImported++;
      } else if (!existingDocIds.has(doc.id)) {
        await ideaVaultDb.put(STORE_DOCUMENTS, doc);
        documentsImported++;
      }
    }

    return { ideasImported, documentsImported, templatesImported };
  },
};

export const DocAssistService = {
  async draftSection(params: {
    documentTitle: string;
    documentType: string;
    section: DocumentSection;
    projectContext?: {
      name: string;
      status?: string;
      category?: string;
      shortDescription?: string;
      notes?: string;
      tags?: string[];
      linkedPipelines?: string[];
      linkedWorksets?: string[];
    };
  }): Promise<string> {
    const res = await fetch('/api/gemini/doc-assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'draft_section',
        ...params,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Failed to generate section draft.');
    }
    return data?.draft || '';
  },

  async reviewCompleteness(params: {
    documentTitle: string;
    documentType: string;
    sections: DocumentSection[];
  }): Promise<DocReviewResult> {
    const res = await fetch('/api/gemini/doc-assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'review_completeness',
        ...params,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Failed to review document completeness.');
    }
    return data?.review as DocReviewResult;
  },
};
