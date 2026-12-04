import * as vscode from 'vscode';
import { z } from 'zod';
import { rangeToJSON, ensureDocumentOpen } from '../adapters/vscodeAdapter';
import { saveParam, saveDocuments } from './saveDocuments';

export const formatDocumentSchema = z.object({
    uri: z.string().describe('File URI or absolute file path'),
    dryRun: z
        .boolean()
        .optional()
        .describe('Preview changes without applying them (default: false)'),
    save: saveParam,
});

export interface TextEdit {
    range: {
        startLine: number;
        startCharacter: number;
        endLine: number;
        endCharacter: number;
    };
    newText: string;
}

export async function formatDocument(
    params: z.infer<typeof formatDocumentSchema>
): Promise<{ success: boolean; edits?: TextEdit[]; saved?: string[]; message?: string }> {
    // Handle both file:// URIs and plain paths
    let uri: vscode.Uri;
    if (params.uri.startsWith('file://')) {
        uri = vscode.Uri.parse(params.uri);
    } else {
        uri = vscode.Uri.file(params.uri);
    }

    // Ensure document is open
    const document = await ensureDocumentOpen(uri);

    const edits = await vscode.commands.executeCommand<vscode.TextEdit[]>(
        'vscode.executeFormatDocumentProvider',
        uri,
        {
            tabSize: 4,
            insertSpaces: true,
        }
    );

    if (!edits || edits.length === 0) {
        return {
            success: false,
            message: 'No formatting changes needed or formatter not available',
        };
    }

    const textEdits: TextEdit[] = edits.map((edit) => ({
        range: rangeToJSON(edit.range),
        newText: edit.newText,
    }));

    // If dry-run, just return the edits without applying
    if (params.dryRun) {
        return {
            success: true,
            edits: textEdits,
            message: `Dry-run: ${edits.length} formatting change(s) would be applied`,
        };
    }

    // Apply the edits
    const workspaceEdit = new vscode.WorkspaceEdit();
    workspaceEdit.set(uri, edits);

    const applied = await vscode.workspace.applyEdit(workspaceEdit);

    if (applied) {
        const saved = params.save === false ? undefined : await saveDocuments([uri]);
        return {
            success: true,
            ...(saved ? { saved } : {}),
            edits: textEdits,
            message: `Successfully formatted document with ${edits.length} change(s)`,
        };
    } else {
        return {
            success: false,
            message: 'Failed to apply formatting changes',
        };
    }
}
