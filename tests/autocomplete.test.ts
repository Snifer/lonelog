jest.mock(
	"obsidian",
	() => ({
		EditorSuggest: class {
			app: unknown;
			constructor(app: unknown) {
				this.app = app;
			}
		},
		PluginSettingTab: class {},
		Setting: class {},
	}),
	{ virtual: true }
);

import type { Editor, EditorSuggestContext } from "obsidian";
import { LonelogAutoComplete } from "../src/utils/autocomplete";
import { NotationParser } from "../src/utils/parser";
import { DEFAULT_SETTINGS, type LonelogSettings } from "../src/settings";
import type LonelogPlugin from "../src/main";

function createEditor(content: string): Editor {
	const lines = content.split("\n");
	return {
		getValue: () => content,
		getLine: (line: number) => lines[line] ?? "",
	} as unknown as Editor;
}

function createPlugin(overrides: Partial<LonelogSettings> = {}): LonelogPlugin {
	return {
		settings: {
			...DEFAULT_SETTINGS,
			...overrides,
		},
	} as unknown as LonelogPlugin;
}

function getSuggestionResults(
	autoComplete: LonelogAutoComplete,
	content: string,
	line: number
) {
	const editor = createEditor(content);
	const lineText = editor.getLine(line);
	const mockFile = { path: "campaign.md" } as never;
	const trigger = autoComplete.onTrigger(
		{ line, ch: lineText.length },
		editor,
		mockFile
	);
	expect(trigger).not.toBeNull();
	if (!trigger) {
		throw new Error("Expected trigger info");
	}
	const context = {
		...trigger,
		editor,
		file: mockFile,
	} as EditorSuggestContext;
	return autoComplete.getSuggestions(context);
}

describe("LonelogAutoComplete combat foe isolation", () => {
	beforeEach(() => {
		NotationParser.clearCache();
	});

	const sampleCampaign = [
		"[COMBAT]",
		"[F:Goblin 1|HP 6|AC 12]",
		"[F:Goblin 1|HP 0|dead]",
		"[F:Orc 1|HP 12]",
		"[/COMBAT]",
		"",
		"### S2 *New Ambush*",
		"[COMBAT]",
		"[F:Goblin 1|HP 8]",
		"[F:Gob",
		"[/COMBAT]",
		"",
		"[F:Gob",
	].join("\n");

	test("includes foes from previous encounters when isolateCombatFoes is false", () => {
		const autoComplete = new LonelogAutoComplete(
			{} as never,
			createPlugin({ isolateCombatFoes: false })
		);

		const results = getSuggestionResults(autoComplete, sampleCampaign, 9);
		expect(Array.isArray(results)).toBe(true);
		const suggestions = results as Array<{ name: string; tags?: string[] }>;

		expect(suggestions).toHaveLength(1);
		expect(suggestions[0]?.name).toBe("Goblin 1");
		expect(suggestions[0]?.tags).toEqual(["HP 0", "dead"]);
	});

	test("restricts foe suggestions to the active combat block when isolateCombatFoes is true", () => {
		const autoComplete = new LonelogAutoComplete(
			{} as never,
			createPlugin({ isolateCombatFoes: true })
		);

		const results = getSuggestionResults(autoComplete, sampleCampaign, 9);
		expect(Array.isArray(results)).toBe(true);
		const suggestions = results as Array<{ name: string; tags?: string[] }>;

		expect(suggestions).toHaveLength(1);
		expect(suggestions[0]?.name).toBe("Goblin 1");
		expect(suggestions[0]?.tags).toEqual(["HP 8"]);
	});

	test("returns no foes inside a fresh empty combat block when isolateCombatFoes is true", () => {
		const freshCombat = [
			"[COMBAT]",
			"[F:Goblin 1|HP 0|dead]",
			"[/COMBAT]",
			"",
			"[COMBAT]",
			"[F:",
		].join("\n");

		const autoComplete = new LonelogAutoComplete(
			{} as never,
			createPlugin({ isolateCombatFoes: true })
		);

		const results = getSuggestionResults(autoComplete, freshCombat, 5);
		expect(results).toEqual([]);
	});

	test("returns no foes outside any combat block when isolateCombatFoes is true", () => {
		const autoComplete = new LonelogAutoComplete(
			{} as never,
			createPlugin({ isolateCombatFoes: true })
		);

		const results = getSuggestionResults(autoComplete, sampleCampaign, 12);
		expect(results).toEqual([]);
	});

	test("excludes archived NPCs from autocomplete when enableNpcArchiving is true", () => {
		const npcCampaign = [
			"[N:Alden|retainer|dead]",
			"[N:Bram|retainer|alive]",
			"[N:Cora|merchant|retired]",
			"[N:",
		].join("\n");

		const archivedAutoComplete = new LonelogAutoComplete(
			{} as never,
			createPlugin({ enableNpcArchiving: true, npcArchiveTags: "dead, archived, retired" })
		);
		const archivedResults = getSuggestionResults(archivedAutoComplete, npcCampaign, 3);
		const archivedSuggestions = archivedResults as Array<{ name: string; archived?: boolean }>;
		expect(archivedSuggestions.map((item) => item.name)).toEqual(["Bram"]);

		const standardAutoComplete = new LonelogAutoComplete(
			{} as never,
			createPlugin({ enableNpcArchiving: false })
		);
		const standardResults = getSuggestionResults(standardAutoComplete, npcCampaign, 3);
		const standardSuggestions = standardResults as Array<{ name: string; archived?: boolean }>;
		expect(standardSuggestions.map((item) => item.name)).toEqual(["Alden", "Bram", "Cora"]);
	});
});
