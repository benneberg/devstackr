import { Tool, Capability } from '../../types';
import { TOOLS } from '../../data/tools';
import { 
  CapabilityConflict, 
  DuplicateDetectionResult, 
  MatchResult, 
  RegistryValidationResult 
} from './types';

export class CapabilityConflictError extends Error {
  public conflicts: CapabilityConflict[];

  constructor(message: string, conflicts: CapabilityConflict[] = []) {
    super(message);
    this.name = 'CapabilityConflictError';
    this.conflicts = conflicts;
  }
}

/**
 * Duplicate Prevention Engine
 * Inspects tool collections to guarantee that no two tools claim the same atomic capability,
 * enforcing the "One capability -> One canonical tool" rule.
 */
export class DuplicatePreventionEngine {
  /**
   * Scans a list of tools and returns any duplicate capability declarations.
   */
  public static detectDuplicates(tools: Tool[]): DuplicateDetectionResult {
    const capabilityMap = new Map<Capability, string>();
    const conflicts: CapabilityConflict[] = [];

    for (const tool of tools) {
      if (!tool.capabilities || !Array.isArray(tool.capabilities)) {
        continue;
      }

      for (const capability of tool.capabilities) {
        if (capabilityMap.has(capability)) {
          const existingToolId = capabilityMap.get(capability)!;
          conflicts.push({
            capability,
            existingToolId,
            attemptedToolId: tool.id,
            reason: `Capability "${capability}" is already claimed by "${existingToolId}" and cannot be assigned to "${tool.id}".`
          });
        } else {
          capabilityMap.set(capability, tool.id);
        }
      }
    }

    return {
      hasDuplicates: conflicts.length > 0,
      conflicts,
      duplicateCount: conflicts.length
    };
  }

  /**
   * Checks if a new tool introduces conflicts against an existing capability map.
   */
  public static checkToolForConflicts(tool: Tool, existingMap: Map<Capability, Tool>): CapabilityConflict[] {
    const conflicts: CapabilityConflict[] = [];

    if (!tool.capabilities || !Array.isArray(tool.capabilities)) {
      return conflicts;
    }

    for (const capability of tool.capabilities) {
      if (existingMap.has(capability)) {
        const existingTool = existingMap.get(capability)!;
        if (existingTool.id !== tool.id) {
          conflicts.push({
            capability,
            existingToolId: existingTool.id,
            attemptedToolId: tool.id,
            reason: `Conflict on capability "${capability}": already registered under tool "${existingTool.id}".`
          });
        }
      }
    }

    return conflicts;
  }
}

/**
 * Capability Registry
 * Central repository of tool capabilities with strict duplicate prevention.
 */
export class CapabilityRegistry {
  private static instance: CapabilityRegistry;
  private capabilityMap: Map<Capability, Tool> = new Map();
  private toolCapabilitiesMap: Map<string, Set<Capability>> = new Map();
  private toolsById: Map<string, Tool> = new Map();

  private constructor() {
    this.initialize();
  }

  public static getInstance(): CapabilityRegistry {
    if (!CapabilityRegistry.instance) {
      CapabilityRegistry.instance = new CapabilityRegistry();
    }
    return CapabilityRegistry.instance;
  }

  private initialize() {
    this.clear();
    this.registerTools(TOOLS);
  }

  public clear() {
    this.capabilityMap.clear();
    this.toolCapabilitiesMap.clear();
    this.toolsById.clear();
  }

  /**
   * Register a single tool, checking for duplicate capabilities.
   */
  public registerTool(tool: Tool, allowOverwrite: boolean = false): void {
    if (!tool || !tool.id) {
      throw new Error("Invalid tool definition: missing tool or id.");
    }

    const conflicts = DuplicatePreventionEngine.checkToolForConflicts(tool, this.capabilityMap);
    
    if (conflicts.length > 0 && !allowOverwrite) {
      const conflictMsg = conflicts.map(c => c.reason).join('\n');
      console.warn(`[CapabilityRegistry] Capability registration conflict:\n${conflictMsg}`);
      throw new CapabilityConflictError(
        `Cannot register tool "${tool.id}" due to ${conflicts.length} capability conflicts.`,
        conflicts
      );
    }

    // Register tool
    this.toolsById.set(tool.id, tool);
    const capsSet = new Set<Capability>();

    if (tool.capabilities && Array.isArray(tool.capabilities)) {
      for (const capability of tool.capabilities) {
        this.capabilityMap.set(capability, tool);
        capsSet.add(capability);
      }
    }

    this.toolCapabilitiesMap.set(tool.id, capsSet);
  }

  /**
   * Register multiple tools, collecting conflicts gracefully or throwing if specified.
   */
  public registerTools(tools: Tool[], ignoreConflicts: boolean = true): CapabilityConflict[] {
    const allConflicts: CapabilityConflict[] = [];

    for (const tool of tools) {
      try {
        this.registerTool(tool, false);
      } catch (err) {
        if (err instanceof CapabilityConflictError) {
          allConflicts.push(...err.conflicts);
          if (!ignoreConflicts) {
            throw err;
          }
        } else {
          console.error(`Failed to register tool ${tool?.id}:`, err);
        }
      }
    }

    return allConflicts;
  }

  /**
   * Unregister a tool and release its capabilities.
   */
  public unregisterTool(toolId: string): boolean {
    const caps = this.toolCapabilitiesMap.get(toolId);
    if (!caps) return false;

    for (const cap of caps) {
      this.capabilityMap.delete(cap);
    }

    this.toolCapabilitiesMap.delete(toolId);
    this.toolsById.delete(toolId);
    return true;
  }

  /**
   * Get the canonical tool implementing a given capability.
   */
  public getToolByCapability(capability: Capability): Tool | undefined {
    return this.capabilityMap.get(capability);
  }

  /**
   * Check if a capability is registered.
   */
  public hasCapability(capability: Capability): boolean {
    return this.capabilityMap.has(capability);
  }

  /**
   * Return all unique registered capabilities.
   */
  public getAllCapabilities(): Capability[] {
    return Array.from(this.capabilityMap.keys());
  }

  /**
   * Get all capabilities assigned to a specific tool.
   */
  public getCapabilitiesForTool(toolId: string): Capability[] {
    const caps = this.toolCapabilitiesMap.get(toolId);
    return caps ? Array.from(caps) : [];
  }

  /**
   * Validate the registry integrity.
   */
  public validate(): RegistryValidationResult {
    const duplicateResult = DuplicatePreventionEngine.detectDuplicates(Array.from(this.toolsById.values()));
    
    return {
      isValid: !duplicateResult.hasDuplicates,
      registeredCount: this.toolsById.size,
      totalCapabilities: this.capabilityMap.size,
      conflicts: duplicateResult.conflicts,
      unmappedCapabilities: []
    };
  }
}

export const capabilityRegistry = CapabilityRegistry.getInstance();

/**
 * Capability Matcher
 * Resolves a sequence of required capabilities into executable tools.
 */
export class CapabilityMatcher {
  constructor(private registry: CapabilityRegistry = capabilityRegistry) {}

  public matchCapabilities(capabilities: Capability[]): MatchResult[] {
    return capabilities.map(cap => {
      const tool = this.registry.getToolByCapability(cap);

      if (!tool) {
        return {
          capability: cap,
          status: 'missing',
          tool: null
        };
      }

      return {
        capability: cap,
        status: 'matched',
        tool,
        confidence: 1.0
      };
    });
  }

  public resolvePipeline(capabilities: Capability[]) {
    const matched = this.matchCapabilities(capabilities);
    const validSteps = matched.filter(m => m.status === 'matched' && m.tool !== null);
    const missing = matched.filter(m => m.status === 'missing');

    return {
      matched,
      tools: validSteps.map(m => m.tool!),
      missingCapabilities: missing.map(m => m.capability),
      isComplete: missing.length === 0
    };
  }
}

export const capabilityMatcher = new CapabilityMatcher();
