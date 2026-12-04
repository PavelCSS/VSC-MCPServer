import * as vscode from 'vscode';
import { z } from 'zod';

export const saveParamDescription = 'Save changed documents to disk after applying (default: true)';

export const saveParam = z.boolean().optional().describe(saveParamDescription);

export async function saveDocuments(uris: vscode.Uri[]): Promise<string[]> {
    const unique = new Map<string, vscode.Uri>();
    for (const uri of uris) {
        unique.set(uri.toString(), uri);
    }

    const saved: string[] = [];
    for (const uri of unique.values()) {
        const document = await vscode.workspace.openTextDocument(uri);
        if (await document.save()) {
            saved.push(uri.fsPath);
        }
    }
    return saved;
}
