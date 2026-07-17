import type { ToolDefinitionWithMeta } from '@/types/toolbox';
import type { PluginToolInfo } from '@/types/plugin';
import {
  DEFAULT_TOOL_CONTRACT_VERSION,
  type ToolCompatibility,
  type ToolContractMetadata,
} from '@/types/tool-contract';
import { isToolDataType } from '@/lib/toolbox/smart-detect';

const BUILTIN_COMPATIBILITY: ToolCompatibility = {
  compatible: true,
  reason: null,
  hostVersion: '',
  declaredContractVersion: DEFAULT_TOOL_CONTRACT_VERSION,
  supportedContractVersion: DEFAULT_TOOL_CONTRACT_VERSION,
  requiredHostRange: null,
  minHostVersion: null,
};

export function buildBuiltInToolContractMetadata(
  tool: ToolDefinitionWithMeta,
): ToolContractMetadata {
  return {
    contractVersion: DEFAULT_TOOL_CONTRACT_VERSION,
    origin: 'builtIn',
    capabilityDeclarations: [...(tool.capabilityDeclarations ?? [])],
    acceptedDataTypes: [...(tool.acceptedDataTypes ?? [])],
    producesDataType: tool.producesDataType,
  };
}

export function buildPluginToolContractMetadata(tool: PluginToolInfo): ToolContractMetadata {
  return {
    contractVersion: tool.contractVersion ?? DEFAULT_TOOL_CONTRACT_VERSION,
    origin: tool.origin ?? 'plugin',
    capabilityDeclarations: [...(tool.capabilityDeclarations ?? [])],
    // Manifest-declared data types, narrowed to the supported set (the Rust
    // manifest validator rejects unknown values; this guards older hosts/data).
    acceptedDataTypes: (tool.acceptedDataTypes ?? []).filter(isToolDataType),
    producesDataType:
      tool.producesDataType && isToolDataType(tool.producesDataType)
        ? tool.producesDataType
        : undefined,
  };
}

export function buildBuiltInCompatibility(): ToolCompatibility {
  return BUILTIN_COMPATIBILITY;
}

export function buildPluginCompatibility(tool: PluginToolInfo): ToolCompatibility {
  return (
    tool.compatibility ?? {
      compatible: true,
      reason: null,
      hostVersion: '',
      declaredContractVersion: tool.contractVersion ?? DEFAULT_TOOL_CONTRACT_VERSION,
      supportedContractVersion: DEFAULT_TOOL_CONTRACT_VERSION,
      requiredHostRange: null,
      minHostVersion: null,
    }
  );
}
