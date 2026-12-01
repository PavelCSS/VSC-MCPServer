import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';

vi.mock('vscode', async () => {
    const { mockVscode } = await import('../test/helpers/mockVscode');
    return mockVscode;
});

import { zodToJsonSchema, getAllTools } from './index';

describe('zodToJsonSchema', () => {
    it('should keep the real type for optional().default() params', () => {
        const schema = z.object({
            n: z.number().optional().default(5),
            b: z.boolean().optional().default(false),
            s: z.string().default('x'),
            req: z.number(),
        });
        const out = zodToJsonSchema(schema);
        expect(out.properties).toEqual({
            n: { type: 'number' },
            b: { type: 'boolean' },
            s: { type: 'string' },
            req: { type: 'number' },
        });
        expect(out.required).toEqual(['req']);
    });

    it('should expose enums inside arrays', () => {
        const out = zodToJsonSchema(z.object({ levels: z.array(z.enum(['a', 'b'])).optional() }));
        expect(out.properties).toEqual({
            levels: { type: 'array', items: { type: 'string', enum: ['a', 'b'] } },
        });
        const diag = getAllTools().find((t) => t.name === 'diagnostics')!.inputSchema.properties as Record<
            string,
            { items?: { enum?: string[] } }
        >;
        expect(diag.severityFilter.items?.enum).toEqual(['Error', 'Warning', 'Information', 'Hint']);
    });

    it('should advertise the real types of registered tools', () => {
        const props = (name: string) =>
            getAllTools().find((t) => t.name === name)!.inputSchema.properties as Record<
                string,
                { type: string }
            >;
        expect(props('workspace_symbols').maxResults.type).toBe('number');
        expect(props('find_references').includeDeclaration.type).toBe('boolean');
        expect(props('open_folder').newWindow.type).toBe('boolean');
    });

    it('should expose an optional workspacePath on workspace-wide tools', () => {
        for (const name of ['workspace_symbols', 'diagnostics', 'search_workspace_files', 'search_workspace_text']) {
            const tool = getAllTools().find((t) => t.name === name)!;
            const props = tool.inputSchema.properties as Record<string, { type: string }>;
            expect(props.workspacePath.type).toBe('string');
            expect(tool.inputSchema.required ?? []).not.toContain('workspacePath');
            expect(tool.description).toContain('workspacePath');
        }
    });
});
