import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from '../data/tools';
import { BUILT_IN_DOCUMENT_TEMPLATES } from '../data/documentTemplates';
import {
  CapabilityConflictError,
  CapabilityMatcher,
  CapabilityRegistry,
  DuplicatePreventionEngine,
} from '../core/capabilities/registry';
import { CertificationSystem } from '../src/services/certificationService';
import { BackupService, DocumentService, safeExternalUrl } from '../lib/ideaVaultDb';
import { DataType, StructuredDocument, Tool } from '../types';

test('tool registry has zero duplicate capability conflicts', () => {
  const result = DuplicatePreventionEngine.detectDuplicates(TOOLS);
  assert.equal(result.hasDuplicates, false, `Unexpected conflicts: ${JSON.stringify(result.conflicts)}`);
  assert.equal(result.duplicateCount, 0);

  const registry = CapabilityRegistry.getInstance();
  const validation = registry.validate();
  assert.equal(validation.isValid, true);
  assert.ok(validation.registeredCount >= TOOLS.length);
});

test('CapabilityRegistry prevents duplicate capability claims and resolves matches', () => {
  const registry = CapabilityRegistry.getInstance();
  const conflictingTool: Tool = {
    id: 'duplicate-jwt-test',
    name: 'Duplicate JWT Decoder',
    category: 'Security',
    description: 'Conflicting test tool',
    longDescription: 'Conflicting test tool',
    features: [],
    tags: [],
    url: '/tools/duplicate-jwt-test',
    rating: 5,
    userCount: 0,
    isLocalModule: true,
    isWidget: false,
    supportsContext: [],
    icon: 'Shield',
    capabilities: ['jwt.decode'],
    inputTypes: [DataType.TEXT],
    outputTypes: [DataType.JSON],
  };

  assert.throws(() => registry.registerTool(conflictingTool, false), CapabilityConflictError);

  const matcher = new CapabilityMatcher(registry);
  const resolved = matcher.resolvePipeline(['jwt.decode', 'json.format']);
  assert.equal(resolved.isComplete, true);
  assert.equal(resolved.tools.length, 2);
});

test('CertificationSystem evaluates openSpecs and checks pipeline safety', () => {
  const stableTool: Tool = {
    id: 'cert-stable-test',
    name: 'Stable Tool',
    category: 'Data',
    description: 'Test',
    longDescription: 'Test',
    features: [],
    tags: [],
    url: '/tools/cert-stable-test',
    rating: 5,
    userCount: 1,
    isLocalModule: true,
    isWidget: false,
    supportsContext: [],
    icon: 'Code',
    capabilities: ['json.format'],
    inputTypes: [DataType.TEXT],
    outputTypes: [DataType.JSON],
    openSpecs: {
      content: 'Spec',
      completeness: 95,
      testCoverage: 90,
      stability: 'stable',
      knownIssues: 0,
    },
  };

  const cert = CertificationSystem.evaluateTool(stableTool);
  assert.equal(cert.status, 'stable');
  assert.ok(cert.score >= 0.85);
  assert.equal(CertificationSystem.isPipelineSafe(cert), true);

  const draftCert = CertificationSystem.evaluateTool({ ...stableTool, openSpecs: undefined });
  assert.equal(draftCert.status, 'draft');
  assert.equal(CertificationSystem.isPipelineSafe(draftCert), false);
});

test('built-in document template library provides 12 unique structured templates', () => {
  assert.equal(BUILT_IN_DOCUMENT_TEMPLATES.length, 12);
  const ids = new Set(BUILT_IN_DOCUMENT_TEMPLATES.map((t) => t.id));
  assert.equal(ids.size, 12);

  for (const tpl of BUILT_IN_DOCUMENT_TEMPLATES) {
    assert.equal(tpl.isBuiltIn, true);
    assert.ok(tpl.sections.length >= 4, `Template "${tpl.id}" should have structured sections`);
    assert.ok(tpl.sections.some((s) => s.required), `Template "${tpl.id}" should have at least one required section`);
  }
});

test('DocumentService.assembleMarkdown compiles front matter and enabled sections in order', () => {
  const doc: StructuredDocument = {
    id: 'doc-1',
    schemaVersion: 1,
    title: 'Pipeline Architecture RFC',
    type: 'engineering-rfc',
    status: 'in-review',
    templateId: 'engineering-rfc',
    templateVersion: 1,
    templateSnapshot: { name: 'Engineering RFC', sections: [] },
    metadata: {
      summary: 'Standardize capability routing.',
      author: 'Engineering',
      createdFor: 'DevTools',
      tags: ['architecture', 'rfc'],
      reviewers: [],
      references: [],
    },
    sections: [
      {
        id: 'b',
        title: 'Proposed Design',
        description: '',
        guidance: '',
        required: true,
        enabled: true,
        order: 1,
        content: 'Use canonical capability IDs.',
      },
      {
        id: 'a',
        title: 'Context',
        description: '',
        guidance: '',
        required: true,
        enabled: true,
        order: 0,
        content: 'Current tool lookup relies on strings.',
      },
      {
        id: 'c',
        title: 'Skipped Section',
        description: '',
        guidance: '',
        required: false,
        enabled: false,
        order: 2,
        content: 'Should not appear',
      },
    ],
    relationships: { ideaIds: [], documentIds: [], pipelineIds: [] },
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T01:00:00.000Z',
  };

  const md = DocumentService.assembleMarkdown(doc, true);
  assert.ok(md.startsWith('---\ntitle: "Pipeline Architecture RFC"'));
  assert.ok(md.includes('> Standardize capability routing.'));
  assert.ok(md.indexOf('## Context') < md.indexOf('## Proposed Design'));
  assert.equal(md.includes('Skipped Section'), false);
});

test('BackupService.parseBackupJson supports IdeaVault v1 & v2 and rejects invalid payloads', () => {
  const v1Payload = JSON.stringify({
    app: 'IdeaVault',
    version: 1,
    ideas: [{ id: 'i1', name: 'CLI Token Inspector', category: 'Security', status: 'Idea' }],
  });
  const v1Preview = BackupService.parseBackupJson(v1Payload);
  assert.equal(v1Preview.sourceVersion, 1);
  assert.equal(v1Preview.ideas.length, 1);
  assert.equal(v1Preview.ideas[0].name, 'CLI Token Inspector');

  const v2Payload = JSON.stringify({
    app: 'IdeaVault',
    backupVersion: 2,
    exportedAt: '2026-12-16T00:00:00.000Z',
    ideas: [{ id: 'i2', name: 'Edge Cache PoC' }],
    documents: [{ id: 'd1', title: 'PoC Report', sections: [] }],
    templates: [],
  });
  const v2Preview = BackupService.parseBackupJson(v2Payload);
  assert.equal(v2Preview.sourceVersion, 2);
  assert.equal(v2Preview.ideas.length, 1);
  assert.equal(v2Preview.documents.length, 1);

  assert.throws(() => BackupService.parseBackupJson('{"foo":"bar"}'));
});

test('safeExternalUrl allows http/https and blocks dangerous URL schemes', () => {
  assert.equal(safeExternalUrl('https://github.com/example/repo'), 'https://github.com/example/repo');
  assert.equal(safeExternalUrl('http://localhost:3000/docs'), 'http://localhost:3000/docs');
  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(safeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(safeExternalUrl('not-a-url'), null);
});
