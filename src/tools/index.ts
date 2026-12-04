import { z } from 'zod';

// Import all tool modules
import { openFolder, getOpenFolders, openFolderSchema, getOpenFoldersSchema } from './workspace';
import { getDocumentSymbols, documentSymbolsSchema } from './documentSymbols';
import { getWorkspaceSymbols, workspaceSymbolsSchema } from './workspaceSymbols';
import { goToDefinition, goToDefinitionSchema } from './goToDefinition';
import { findReferences, findReferencesSchema } from './findReferences';
import { getHoverInfo, hoverInfoSchema } from './hoverInfo';
import { getDiagnostics, diagnosticsSchema } from './diagnostics';
import { getCallHierarchy, callHierarchySchema } from './callHierarchy';
import { getCompletions, completionsSchema } from './completions';
import { getSignatureHelp, signatureHelpSchema } from './signatureHelp';
import { getTypeHierarchy, typeHierarchySchema } from './typeHierarchy';
import { getCodeActions, codeActionsSchema } from './codeActions';
import { getDocumentHighlights, documentHighlightsSchema } from './documentHighlights';
import { getFoldingRanges, foldingRangesSchema } from './foldingRanges';
import { getInlayHints, inlayHintsSchema } from './inlayHints';
import { getSemanticTokens, semanticTokensSchema } from './semanticTokens';
import { getCodeLens, codeLensSchema } from './codeLens';
import { getDocumentLinks, documentLinksSchema } from './documentLinks';
import { getSelectionRange, selectionRangeSchema } from './selectionRange';
import { getDocumentColors, documentColorsSchema } from './documentColors';
import { searchWorkspaceFiles, workspaceFileSearchSchema } from './workspaceFileSearch';
import { searchWorkspaceText, workspaceTextSearchSchema } from './workspaceTextSearch';
import { formatDocument, formatDocumentSchema } from './formatDocument';
import { formatRange, formatRangeSchema } from './formatRange';
import { organizeImports, organizeImportsSchema } from './organizeImports';
import { renameSymbol, renameSymbolSchema } from './renameSymbol';
import { applyCodeAction, applyCodeActionSchema } from './applyCodeAction';

// Tool definition type for MCP
interface ToolDefinition {
    name: string;
    description: string;
    inputSchema: {
        type: 'object';
        properties: Record<string, unknown>;
        required?: string[];
    };
}

// Tool registry
interface ToolEntry {
    definition: ToolDefinition;
    handler: (params: Record<string, unknown>) => Promise<unknown>;
    schema: z.ZodObject<z.ZodRawShape>;
}

function typeToJson(type: z.ZodTypeAny): Record<string, unknown> {
    let inner = type;
    while (
        inner instanceof z.ZodOptional ||
        inner instanceof z.ZodDefault ||
        inner instanceof z.ZodEffects
    ) {
        inner =
            inner instanceof z.ZodOptional
                ? inner.unwrap()
                : inner instanceof z.ZodDefault
                  ? inner._def.innerType
                  : inner._def.schema;
    }
    if (inner instanceof z.ZodNumber) {
        return { type: 'number' };
    }
    if (inner instanceof z.ZodBoolean) {
        return { type: 'boolean' };
    }
    if (inner instanceof z.ZodArray) {
        return { type: 'array', items: typeToJson(inner.element) };
    }
    if (inner instanceof z.ZodEnum) {
        return { type: 'string', enum: inner.options };
    }
    return { type: 'string' };
}

export function zodToJsonSchema(schema: z.ZodObject<z.ZodRawShape>): ToolDefinition['inputSchema'] {
    const shape = schema.shape;
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const [key, value] of Object.entries(shape)) {
        const zodType = value as z.ZodTypeAny;
        const description = zodType.description;

        let innerType = zodType;
        let isOptional = false;

        while (innerType instanceof z.ZodOptional || innerType instanceof z.ZodDefault) {
            isOptional = true;
            innerType =
                innerType instanceof z.ZodOptional ? innerType.unwrap() : innerType._def.innerType;
        }

        const jsonType = typeToJson(innerType);
        if (description) {
            jsonType.description = description;
        }

        properties[key] = jsonType;

        if (!isOptional) {
            required.push(key);
        }
    }

    return {
        type: 'object',
        properties,
        required: required.length > 0 ? required : undefined,
    };
}

const tools: Map<string, ToolEntry> = new Map();

// Register all tools
function registerTool(
    name: string,
    description: string,
    schema: z.ZodObject<z.ZodRawShape>,
    handler: (params: Record<string, unknown>) => Promise<unknown>
): void {
    tools.set(name, {
        definition: {
            name,
            description,
            inputSchema: zodToJsonSchema(schema),
        },
        handler,
        schema,
    });
}

// Register workspace tools
registerTool(
    'open_folder',
    'Open a workspace folder in VSCode',
    openFolderSchema,
    openFolder as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_open_folders',
    'Get the currently open workspace folder(s)',
    getOpenFoldersSchema,
    getOpenFolders as (params: Record<string, unknown>) => Promise<unknown>
);

// Register semantic tools
registerTool(
    'document_symbols',
    'Get all symbols (functions, classes, variables) in a document',
    documentSymbolsSchema,
    getDocumentSymbols as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'workspace_symbols',
    'Search for symbols in one workspace folder; pass the session cwd as workspacePath',
    workspaceSymbolsSchema,
    getWorkspaceSymbols as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'go_to_definition',
    'Find the definition of a symbol at a specific position',
    goToDefinitionSchema,
    goToDefinition as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'find_references',
    'Find all references to a symbol at a specific position',
    findReferencesSchema,
    findReferences as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'hover_info',
    'Get hover information (type, documentation) for a position',
    hoverInfoSchema,
    getHoverInfo as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'diagnostics',
    'Get diagnostic problems (errors, warnings) for a file or one workspace folder; pass the session cwd as workspacePath',
    diagnosticsSchema,
    getDiagnostics as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'call_hierarchy',
    'Get incoming and outgoing calls for a function or method',
    callHierarchySchema,
    getCallHierarchy as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_completions',
    'Get code completion suggestions at a position (IntelliSense)',
    completionsSchema,
    getCompletions as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_signature_help',
    'Get function signature and parameter information at a position',
    signatureHelpSchema,
    getSignatureHelp as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_type_hierarchy',
    'Get type hierarchy (supertypes/inheritance or subtypes/implementations)',
    typeHierarchySchema,
    getTypeHierarchy as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_code_actions',
    'Get available code actions (quick fixes, refactorings) for a range',
    codeActionsSchema,
    getCodeActions as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_document_highlights',
    'Get all occurrences of a symbol at a position within the document',
    documentHighlightsSchema,
    getDocumentHighlights as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_folding_ranges',
    'Get collapsible regions (functions, classes, blocks) in a document',
    foldingRangesSchema,
    getFoldingRanges as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_inlay_hints',
    'Get inline parameter names and type hints for a range',
    inlayHintsSchema,
    getInlayHints as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_semantic_tokens',
    'Get detailed semantic token information (types, modifiers) for syntax understanding',
    semanticTokensSchema,
    getSemanticTokens as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_code_lens',
    'Get code lens information (reference counts, test status, etc.) for a document',
    codeLensSchema,
    getCodeLens as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_document_links',
    'Get clickable links (URLs, file paths) found in a document',
    documentLinksSchema,
    getDocumentLinks as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_selection_range',
    'Get semantic selection ranges (expand/shrink selection by syntax nodes)',
    selectionRangeSchema,
    getSelectionRange as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'get_document_colors',
    'Get color information from a document (CSS colors, theme colors, etc.)',
    documentColorsSchema,
    getDocumentColors as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'search_workspace_files',
    'Search for files in one workspace folder using glob patterns; pass the session cwd as workspacePath',
    workspaceFileSearchSchema,
    searchWorkspaceFiles as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'search_workspace_text',
    'Search for text or regex patterns in one workspace folder; pass the session cwd as workspacePath',
    workspaceTextSearchSchema,
    searchWorkspaceText as (params: Record<string, unknown>) => Promise<unknown>
);

// Write operation tools
registerTool(
    'format_document',
    'Format a document using the configured formatter and save it (supports dry-run, save=false to skip saving)',
    formatDocumentSchema,
    formatDocument as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'format_range',
    'Format a specific range in a document and save it (supports dry-run, save=false to skip saving)',
    formatRangeSchema,
    formatRange as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'organize_imports',
    'Organize and sort import statements in a document and save it (supports dry-run, save=false to skip saving)',
    organizeImportsSchema,
    organizeImports as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'rename_symbol',
    'Rename a symbol across all references in the workspace and save changed files (supports dry-run, save=false to skip saving)',
    renameSymbolSchema,
    renameSymbol as (params: Record<string, unknown>) => Promise<unknown>
);

registerTool(
    'apply_code_action',
    'Apply a specific code action (quick fix or refactoring) by title and save changed files (supports dry-run, save=false to skip saving)',
    applyCodeActionSchema,
    applyCodeAction as (params: Record<string, unknown>) => Promise<unknown>
);

// Export functions
export function getAllTools(): ToolDefinition[] {
    return Array.from(tools.values()).map((entry) => entry.definition);
}

export async function callTool(
    name: string,
    params: Record<string, unknown>
): Promise<unknown> {
    const entry = tools.get(name);

    if (!entry) {
        throw new Error(`Unknown tool: ${name}`);
    }

    // Validate params with zod schema
    const validatedParams = entry.schema.parse(params);

    // Call the handler
    return entry.handler(validatedParams);
}
