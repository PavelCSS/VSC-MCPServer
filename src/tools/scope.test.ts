import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('vscode', async () => {
    const { mockVscode } = await import('../test/helpers/mockVscode');
    return mockVscode;
});

import { resolveScopeFolderOrDefault } from './scope';
import { mockVscode, resetMocks, MockUri } from '../test/helpers/mockVscode';

const app = { uri: MockUri.file('/w/app'), name: 'app' };
const lib = { uri: MockUri.file('/w/lib'), name: 'lib' };

describe('resolveScopeFolderOrDefault', () => {
    const original = mockVscode.workspace.workspaceFolders;
    const ws = mockVscode.workspace as Record<string, unknown>;
    const win = mockVscode.window as Record<string, unknown>;

    beforeEach(() => {
        resetMocks();
        mockVscode.workspace.workspaceFolders = [app, lib];
        ws.getWorkspaceFolder = vi.fn((uri: MockUri) => [app, lib].find((f) => uri.fsPath.startsWith(f.uri.fsPath)));
        win.activeTextEditor = undefined;
    });

    afterEach(() => {
        mockVscode.workspace.workspaceFolders = original;
        delete ws.getWorkspaceFolder;
        delete win.activeTextEditor;
    });

    it('should pick the folder that matches workspacePath', () => {
        win.activeTextEditor = { document: { uri: MockUri.file('/w/app/a.ts') } };
        expect(resolveScopeFolderOrDefault('/w/lib/src')).toBe(lib);
    });

    it('should fall back to the active editor folder', () => {
        win.activeTextEditor = { document: { uri: MockUri.file('/w/lib/a.ts') } };
        expect(resolveScopeFolderOrDefault(undefined)).toBe(lib);
        expect(resolveScopeFolderOrDefault('/other')).toBe(lib);
    });

    it('should fall back to the first folder without an active editor', () => {
        expect(resolveScopeFolderOrDefault(undefined)).toBe(app);
    });

    it('should return undefined without folders', () => {
        mockVscode.workspace.workspaceFolders = undefined;
        expect(resolveScopeFolderOrDefault(undefined)).toBeUndefined();
    });
});
