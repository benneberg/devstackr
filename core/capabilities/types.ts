import { Tool, Capability, DataType } from '../../types';

export type { Capability, DataType };

export type CapabilityDomain = 
  | 'security'
  | 'data'
  | 'web'
  | 'devops'
  | 'formatting'
  | 'media'
  | 'code'
  | 'utilities';

export interface CapabilityDefinition {
  id: Capability;
  name: string;
  description: string;
  domain: CapabilityDomain;
  defaultInputType: DataType;
  defaultOutputType: DataType;
  isStateless?: boolean;
}

export interface CapabilityConflict {
  capability: Capability;
  existingToolId: string;
  attemptedToolId: string;
  reason: string;
}

export interface DuplicateDetectionResult {
  hasDuplicates: boolean;
  conflicts: CapabilityConflict[];
  duplicateCount: number;
}

export interface MatchResult {
  capability: Capability;
  status: 'matched' | 'missing' | 'ambiguous';
  tool: Tool | null;
  confidence?: number;
}

export interface RegistryValidationResult {
  isValid: boolean;
  registeredCount: number;
  totalCapabilities: number;
  conflicts: CapabilityConflict[];
  unmappedCapabilities: Capability[];
}
