jest.mock(
	"obsidian",
	() => ({
		Modal: class {},
		PluginSettingTab: class {},
		Setting: class {},
	}),
	{ virtual: true }
);

import type { App, Editor } from "obsidian";
import { TemplateCommands, renderTemplateText } from "../src/commands/templates";
import { DEFAULT_SETTINGS, type LonelogSettings } from "../src/settings";

function createMockEditor(content: string, cursorLine = 0, cursorCh = 0) {
	let text = content;
	let cursor = { line: cursorLine, ch: cursorCh };
	let selectionFrom = { ...cursor };
	let selectionTo = { ...cursor };

	const editor = {
		getValue: () => text,
		getCursor: () => cursor,
		replaceSelection: (replacement: string) => {
			const lines = text.split("\n");
			const lineText = lines[cursor.line] ?? "";
			const before = lines.slice(0, cursor.line).join("\n") + (cursor.line > 0 ? "\n" : "") + lineText.slice(0, cursor.ch);
			const after = lineText.slice(cursor.ch) + (cursor.line < lines.length - 1 ? "\n" + lines.slice(cursor.line + 1).join("\n") : "");
			text = before + replacement + after;
		},
		setCursor: (pos: { line: number; ch: number }) => {
			cursor = pos;
		},
		setSelection: (from: { line: number; ch: number }, to: { line: number; ch: number }) => {
			selectionFrom = from;
			selectionTo = to;
		},
	} as unknown as Editor;

	return {
		editor,
		getText: () => text,
		getCursorPos: () => cursor,
		getSelectionRange: () => ({ from: selectionFrom, to: selectionTo }),
	};
}

describe("TemplateCommands customizable templates & numbering", () => {
	test("renderTemplateText substitutes variables and resolves {{cursor}} offset", () => {
		const rendered = renderTemplateText("## {{date}} #session\n{{cursor}}Notes", {
			date: "2026-11-30",
		});
		expect(rendered.text).toBe("## 2026-11-30 #session\nNotes");
		expect(rendered.cursorOffset).toEqual({ line: 1, ch: 0 });
	});

	test("getNextSessionNumber counts custom session headers when enabled", () => {
		const content = "## Sesión 1 — 2026-11-28\n\n## 2026-12-01 #session\n";
		const { editor } = createMockEditor(content);
		const settings: LonelogSettings = {
			...DEFAULT_SETTINGS,
			enableCustomSessionSceneRules: true,
			customSessionPattern: "Session, Sesión, #session",
		};

		expect(TemplateCommands.getNextSessionNumber(editor)).toBe(1);
		expect(TemplateCommands.getNextSessionNumber(editor, settings)).toBe(3);
	});

	test("insertSessionHeader supports custom date-only template without Recap or Goals", () => {
		const mock = createMockEditor("", 0, 0);
		const settings: LonelogSettings = {
			...DEFAULT_SETTINGS,
			sessionHeaderTemplate: "## {{date}} #session\n{{cursor}}",
		};

		TemplateCommands.insertSessionHeader(mock.editor, settings);
		expect(mock.getText()).toMatch(/^## \d{4}-\d{2}-\d{2} #session\n$/);
		expect(mock.getText()).not.toContain("Recap");
		expect(mock.getCursorPos()).toEqual({ line: 1, ch: 0 });
	});

	test("insertSceneMarker supports custom scene template with date placeholder and auto-numbering", () => {
		const content = "## Sesión 1\n### S1a *Prólogo*\n";
		const mock = createMockEditor(content, 2, 0);
		const settings: LonelogSettings = {
			...DEFAULT_SETTINGS,
			enableCustomSessionSceneRules: true,
			customSessionPattern: "Session, Sesión",
			promptForSceneContext: false,
			sceneMarkerTemplate: "### {{number}} ({{date}}) *{{context}}*\n\n",
		};

		TemplateCommands.insertSceneMarker(
			{} as App,
			mock.editor,
			false,
			false,
			settings
		);

		expect(mock.getText()).toContain("### S1b (");
		expect(mock.getText()).toContain(") *Scene context*");
		const range = mock.getSelectionRange();
		expect(range.to.ch - range.from.ch).toBe("Scene context".length);
	});
});
