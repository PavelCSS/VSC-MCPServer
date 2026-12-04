import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('vscode', async () => {
    const { mockVscode } = await import('../test/helpers/mockVscode');
    return mockVscode;
});

import { renameSymbol } from './renameSymbol';
import { formatDocument } from './formatDocument';
import { formatRange } from './formatRange';
import { organizeImports } from './organizeImports';
import { applyCodeAction } from './applyCodeAction';
import { saveDocuments } from './saveDocuments';
import {
    mockVscode,
    resetMocks,
    MockUri,
    MockTextDocument,
    MockWorkspaceEdit,
    MockTextEdit,
    MockRange,
    MockPosition,
    MockCodeAction,
} from '../test/helpers/mockVscode';

const FILE_A = '/test/a.ts';
const FILE_B = '/test/b.ts';

function textEdit() {
    return new MockTextEdit(new MockRange(new MockPosition(0, 0), new MockPosition(0, 1)), 'x');
}

function twoFileEdit() {
    const edit = new MockWorkspaceEdit();
    edit.set(MockUri.file(FILE_A), [textEdit()]);
    edit.set(MockUri.file(FILE_B), [textEdit()]);
    return edit;
}

function oneFileEdit() {
    const edit = new MockWorkspaceEdit();
    edit.set(MockUri.file(FILE_A), [textEdit()]);
    return edit;
}

const docs = new Map<string, MockTextDocument>();

beforeEach(() => {
    resetMocks();
    docs.clear();
    mockVscode.workspace.applyEdit.mockResolvedValue(true);
    mockVscode.workspace.openTextDocument.mockImplementation((uri: MockUri) => {
        if (!docs.has(uri.fsPath)) {
            docs.set(uri.fsPath, new MockTextDocument(uri, 'typescript', 1, 'content'));
        }
        return Promise.resolve(docs.get(uri.fsPath));
    });
});

function saveCalls() {
    return [...docs.values()].filter((d) => d.save.mock.calls.length > 0).map((d) => d.uri.fsPath);
}

describe('saveDocuments', () => {
    it('saves each unique uri once and returns the paths', async () => {
        const saved = await saveDocuments([
            MockUri.file(FILE_A),
            MockUri.file(FILE_A),
            MockUri.file(FILE_B),
        ] as never);
        expect(saved).toEqual([FILE_A, FILE_B]);
        expect(docs.get(FILE_A)!.save).toHaveBeenCalledTimes(1);
    });

    it('skips a path when save returns false', async () => {
        const doc = new MockTextDocument(MockUri.file(FILE_A), 'typescript', 1, '');
        doc.save.mockResolvedValue(false);
        docs.set(FILE_A, doc);
        expect(await saveDocuments([MockUri.file(FILE_A)] as never)).toEqual([]);
    });
});

describe('save param', () => {
    const renameArgs = { uri: FILE_A, line: 0, character: 0, newName: 'n' };
    const rangeArgs = { uri: FILE_A, startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 1 };

    describe('rename_symbol', () => {
        beforeEach(() => mockVscode.commands.executeCommand.mockResolvedValue(twoFileEdit()));

        it('saves all affected files by default', async () => {
            const result = await renameSymbol(renameArgs);
            expect(result.saved).toEqual([FILE_A, FILE_B]);
            expect(saveCalls()).toEqual([FILE_A, FILE_B]);
        });

        it('saves nothing when save=false', async () => {
            const result = await renameSymbol({ ...renameArgs, save: false });
            expect(result.saved).toBeUndefined();
            expect(saveCalls()).toEqual([]);
        });

        it('saves nothing on dryRun', async () => {
            const result = await renameSymbol({ ...renameArgs, dryRun: true });
            expect(result.saved).toBeUndefined();
            expect(saveCalls()).toEqual([]);
        });

        it('saves nothing when applyEdit fails', async () => {
            mockVscode.workspace.applyEdit.mockResolvedValue(false);
            const result = await renameSymbol(renameArgs);
            expect(result.success).toBe(false);
            expect(saveCalls()).toEqual([]);
        });
    });

    describe('format_document', () => {
        beforeEach(() => mockVscode.commands.executeCommand.mockResolvedValue([textEdit()]));

        it('saves by default', async () => {
            const result = await formatDocument({ uri: FILE_A });
            expect(result.saved).toEqual([FILE_A]);
        });

        it('does not save when save=false', async () => {
            const result = await formatDocument({ uri: FILE_A, save: false });
            expect(result.saved).toBeUndefined();
            expect(saveCalls()).toEqual([]);
        });
    });

    describe('format_range', () => {
        beforeEach(() => mockVscode.commands.executeCommand.mockResolvedValue([textEdit()]));

        it('saves by default', async () => {
            const result = await formatRange(rangeArgs);
            expect(result.saved).toEqual([FILE_A]);
        });

        it('does not save when save=false', async () => {
            const result = await formatRange({ ...rangeArgs, save: false });
            expect(result.saved).toBeUndefined();
            expect(saveCalls()).toEqual([]);
        });
    });

    describe('organize_imports', () => {
        beforeEach(() => {
            const action = new MockCodeAction(
                'Organize Imports',
                mockVscode.CodeActionKind.SourceOrganizeImports,
                oneFileEdit()
            );
            mockVscode.commands.executeCommand.mockResolvedValue([action]);
        });

        it('saves by default', async () => {
            const result = await organizeImports({ uri: FILE_A });
            expect(result.saved).toEqual([FILE_A]);
        });

        it('does not save when save=false', async () => {
            const result = await organizeImports({ uri: FILE_A, save: false });
            expect(result.saved).toBeUndefined();
            expect(saveCalls()).toEqual([]);
        });
    });

    describe('apply_code_action', () => {
        const args = { ...rangeArgs, actionTitle: 'Fix' };
        beforeEach(() => {
            const action = new MockCodeAction('Fix', { value: 'quickfix' }, twoFileEdit());
            mockVscode.commands.executeCommand.mockResolvedValue([action]);
        });

        it('saves all affected files by default', async () => {
            const result = await applyCodeAction(args);
            expect(result.saved).toEqual([FILE_A, FILE_B]);
        });

        it('does not save when save=false', async () => {
            const result = await applyCodeAction({ ...args, save: false });
            expect(result.saved).toBeUndefined();
            expect(saveCalls()).toEqual([]);
        });
    });
});
