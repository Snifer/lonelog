import { App, Editor, Modal, Setting } from "obsidian";
import { DEFAULT_SETTINGS, getParserOptions, type LonelogSettings } from "../settings";
import { parseSceneHeaderLine, parseSessionHeaderLine } from "../utils/parser";

/**
 * Render a user-configurable template string replacing {{placeholders}} and
 * locating an optional {{cursor}} marker relative to the insertion start.
 */
export function renderTemplateText(
	template: string,
	variables: Record<string, string>
): { text: string; cursorOffset: { line: number; ch: number } | null } {
	let rendered = template;
	for (const [key, value] of Object.entries(variables)) {
		rendered = rendered.split(`{{${key}}}`).join(value);
	}

	const cursorToken = "{{cursor}}";
	const cursorIndex = rendered.indexOf(cursorToken);
	if (cursorIndex === -1) {
		return { text: rendered, cursorOffset: null };
	}

	const beforeCursor = rendered.slice(0, cursorIndex);
	const beforeLines = beforeCursor.split("\n");
	const lineOffset = beforeLines.length - 1;
	const chOffset = (beforeLines[beforeLines.length - 1] ?? "").length;

	return {
		text: rendered.split(cursorToken).join(""),
		cursorOffset: { line: lineOffset, ch: chOffset },
	};
}

// Campaign Header Modal and related types
export interface CampaignHeaderData {
	title: string;
	ruleset: string;
	genre: string;
	player: string;
	pcs: string;
}

export class CampaignHeaderModal extends Modal {
	title: string = "";
	ruleset: string = "";
	genre: string = "";
	player: string = "";
	pcs: string = "";
	onSubmit: (data: CampaignHeaderData) => void;

	constructor(app: App, onSubmit: (data: CampaignHeaderData) => void) {
		super(app);
		this.onSubmit = onSubmit;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.createEl("h2", { text: "New campaign header" });

		new Setting(contentEl)
			.setName("Campaign title")
			.addText((text) => {
				text.onChange((value) => {
					this.title = value;
				});
				text.inputEl.focus();
			});

		new Setting(contentEl)
			.setName("Ruleset")
			.setDesc("E.g., ironsworn, mythic gme, loner")
			.addText((text) =>
				text.onChange((value) => {
					this.ruleset = value;
				})
			);

		new Setting(contentEl)
			.setName("Genre")
			.setDesc("E.g., fantasy, sci-fi, horror")
			.addText((text) =>
				text.onChange((value) => {
					this.genre = value;
				})
			);

		new Setting(contentEl)
			.setName("Player name")
			.addText((text) =>
				text.onChange((value) => {
					this.player = value;
				})
			);

		new Setting(contentEl)
			.setName("Player characters")
			.setDesc("E.g., alex [pc:alex|hp 8]")
			.addText((text) =>
				text.onChange((value) => {
					this.pcs = value;
				})
			);

		new Setting(contentEl).addButton((btn) =>
			btn
				.setButtonText("Create")
				.setCta()
				.onClick(() => {
					this.close();
					this.onSubmit({
						title: this.title,
						ruleset: this.ruleset,
						genre: this.genre,
						player: this.player,
						pcs: this.pcs,
					});
				})
		);
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Event/Clock Modal
export class EventClockModal extends Modal {
	eventName: string = "";
	maxValue: string = "6";
	onSubmit: (eventName: string, maxValue: number) => void;
	defaultName: string;

	constructor(app: App, onSubmit: (eventName: string, maxValue: number) => void, defaultName: string = "") {
		super(app);
		this.onSubmit = onSubmit;
		this.defaultName = defaultName;
		this.eventName = defaultName;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.createEl("h2", { text: "New event/clock" });

		new Setting(contentEl)
			.setName("Event name")
			.setDesc("Name of the event or clock to track")
			.addText((text) => {
				text.setValue(this.defaultName);
				text.onChange((value) => {
					this.eventName = value;
				});
				// Select all so user can immediately type a new name
				text.inputEl.focus();
				text.inputEl.select();
			});

		new Setting(contentEl)
			.setName("Maximum value")
			.setDesc("Total number of steps for this event (default: 6)")
			.addText((text) => {
				text.setValue("6");
				text.onChange((value) => {
					this.maxValue = value;
				});
				// Submit on Enter key
				text.inputEl.addEventListener("keydown", (evt) => {
					if (evt.key === "Enter") {
						this.submit();
					}
				});
			});

		new Setting(contentEl).addButton((btn) =>
			btn
				.setButtonText("Insert")
				.setCta()
				.onClick(() => {
					this.submit();
				})
		);
	}

	submit() {
		const max = parseInt(this.maxValue) || 6;
		this.close();
		this.onSubmit(this.eventName, max);
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Track Modal
export class TrackModal extends Modal {
	trackName: string = "";
	maxValue: string = "6";
	onSubmit: (trackName: string, maxValue: number) => void;

	constructor(app: App, onSubmit: (trackName: string, maxValue: number) => void) {
		super(app);
		this.onSubmit = onSubmit;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.createEl("h2", { text: "Track" });

		new Setting(contentEl)
			.setName("Track name")
			.setDesc("Name of the track to monitor")
			.addText((text) => {
				text.onChange((value) => {
					this.trackName = value;
				});
				text.inputEl.focus();
			});

		new Setting(contentEl)
			.setName("Maximum value")
			.setDesc("Total number of steps for this track (default: 6)")
			.addText((text) => {
				text.setValue("6");
				text.onChange((value) => {
					this.maxValue = value;
				});
				// Submit on Enter key
				text.inputEl.addEventListener("keydown", (evt) => {
					if (evt.key === "Enter") {
						this.submit();
					}
				});
			});

		new Setting(contentEl).addButton((btn) =>
			btn
				.setButtonText("Insert")
				.setCta()
				.onClick(() => {
					this.submit();
				})
		);
	}

	submit() {
		const max = parseInt(this.maxValue) || 6;
		this.close();
		this.onSubmit(this.trackName, max);
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Scene Context Modal
export class SceneContextModal extends Modal {
	context: string = "";
	onSubmit: (context: string) => void;

	constructor(app: App, onSubmit: (context: string) => void) {
		super(app);
		this.onSubmit = onSubmit;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.createEl("h2", { text: "Scene context" });
		new Setting(contentEl)
			.setName("Context")
			 
			.setDesc(
				"E.g., 'dark alley, midnight' or 'lighthouse tower, dusk'"
			)
			.addText((text) => {
				text.onChange((value) => {
					this.context = value;
				});
				text.inputEl.focus();
				// Submit on Enter key
				text.inputEl.addEventListener("keydown", (evt) => {
					if (evt.key === "Enter") {
						this.close();
						this.onSubmit(this.context);
					}
				});
			});

		new Setting(contentEl).addButton((btn) =>
			btn
				.setButtonText("Insert")
				.setCta()
				.onClick(() => {
					this.close();
					this.onSubmit(this.context);
				})
		);
	}

	onClose() {
		const { contentEl } = this;
		contentEl.empty();
	}
}

// Template Commands
export class TemplateCommands {
	/**
	 * Insert campaign header with YAML frontmatter
	 */
	static insertCampaignHeader(app: App, editor: Editor): void {
		new CampaignHeaderModal(app, (data) => {
			const today = new Date().toISOString().split("T")[0];

			const yaml = `---
title: ${data.title}
ruleset: ${data.ruleset}
genre: ${data.genre}
player: ${data.player}
pcs: ${data.pcs}
start_date: ${today}
last_update: ${today}
tools: 
themes: 
tone: 
notes: 
---

# ${data.title}

`;

			// Insert at beginning of document
			editor.replaceRange(yaml, { line: 0, ch: 0 });
		}).open();
	}

	/**
	 * Detect the next session number by scanning for existing sessions
	 */
	static getNextSessionNumber(editor: Editor, settings?: LonelogSettings): number {
		const content = editor.getValue();
		const lines = content.split("\n");
		const options = settings ? getParserOptions(settings) : undefined;
		let maxSession = 0;
		let sessionCount = 0;

		for (const line of lines) {
			const header = parseSessionHeaderLine(line, options);
			if (!header) continue;
			sessionCount++;
			if (header.number !== undefined && header.number > maxSession) {
				maxSession = header.number;
			}
		}

		return Math.max(maxSession, sessionCount) + 1;
	}

	/**
	 * Insert session header with auto-numbering and date
	 */
	static insertSessionHeader(editor: Editor, settings?: LonelogSettings): void {
		const sessionNum = this.getNextSessionNumber(editor, settings);
		const today = new Date().toISOString().split("T")[0] ?? "";
		const rawTemplate =
			settings?.sessionHeaderTemplate && settings.sessionHeaderTemplate.trim().length > 0
				? settings.sessionHeaderTemplate
				: DEFAULT_SETTINGS.sessionHeaderTemplate;

		const { text, cursorOffset } = renderTemplateText(rawTemplate, {
			number: String(sessionNum),
			date: today,
		});

		const cursor = editor.getCursor();
		editor.replaceSelection(text);

		if (cursorOffset) {
			editor.setCursor({
				line: cursor.line + cursorOffset.line,
				ch: cursorOffset.line === 0 ? cursor.ch + cursorOffset.ch : cursorOffset.ch,
			});
		}
	}

	/**
	 * Detect the next scene number in the current session
	 */
	static getNextSceneNumber(editor: Editor, settings?: LonelogSettings): string {
		const content = editor.getValue();
		const cursor = editor.getCursor();
		const lines = content.split("\n");
		const options = settings ? getParserOptions(settings) : undefined;

		// Find the most recent session header before cursor
		let currentSessionLine = -1;
		for (let i = cursor.line; i >= 0; i--) {
			const line = lines[i];
			if (line && parseSessionHeaderLine(line, options)) {
				currentSessionLine = i;
				break;
			}
		}

		// Look at the scene marker IMMEDIATELY before the cursor to detect current format
		let lastSceneMarker = "";
		let sceneCountInSession = 0;
		for (let i = cursor.line; i >= 0; i--) {
			// Stop if we hit a new session
			if (i < currentSessionLine && currentSessionLine !== -1) break;

			const line = lines[i];
			if (!line) continue;
			const parsedScene = parseSceneHeaderLine(line, options);
			if (parsedScene) {
				sceneCountInSession++;
				if (!lastSceneMarker && parsedScene.number) {
					lastSceneMarker = parsedScene.number;
				}
			}
		}

		// Case A: Parallel Thread (T1-S5 -> T1-S6)
		const threadMatch = lastSceneMarker.match(/^T(\d+)-S(\d+)/i);
		if (threadMatch && threadMatch[1] && threadMatch[2]) {
			const threadNum = threadMatch[1];
			const sceneNum = parseInt(threadMatch[2]);
			return `T${threadNum}-S${sceneNum + 1}`;
		}

		// Case B: Flashback (S3a -> S3b)
		const flashbackMatch = lastSceneMarker.match(/^S(\d+)([a-z]+)/i);
		if (flashbackMatch && flashbackMatch[1] && flashbackMatch[2]) {
			const sceneNum = flashbackMatch[1];
			const suffix = flashbackMatch[2];
			// Increment last character of suffix
			const lastChar = suffix.charCodeAt(suffix.length - 1);
			const nextSuffix = suffix.substring(0, suffix.length - 1) + String.fromCharCode(lastChar + 1);
			return `S${sceneNum}${nextSuffix}`;
		}

		// Case C: Standard Scene (S5 -> S6)
		const standardMatch = lastSceneMarker.match(/^S(\d+)$/i);
		if (standardMatch && standardMatch[1]) {
			return `S${parseInt(standardMatch[1]) + 1}`;
		}

		// Case D: Custom numbered scene (e.g., Escena 2 -> Escena 3)
		const customNumMatch = lastSceneMarker.match(/^(.+?)\s+(\d+)$/);
		if (customNumMatch && customNumMatch[2]) {
			return `S${parseInt(customNumMatch[2], 10) + 1}`;
		}

		// Fallback: search whole session (original logic)
		let nextSessionLine = lines.length;
		for (let i = cursor.line + 1; i < lines.length; i++) {
			const line = lines[i];
			if (line && parseSessionHeaderLine(line, options)) {
				nextSessionLine = i;
				break;
			}
		}

		let lastScene = 0;
		const startLine = currentSessionLine >= 0 ? currentSessionLine : 0;
		for (let i = startLine; i < nextSessionLine; i++) {
			const match = lines[i]?.match(/^### S(\d+)/);
			if (match && match[1]) {
				const sceneNum = parseInt(match[1]);
				if (sceneNum > lastScene) {
					lastScene = sceneNum;
				}
			}
		}

		return `S${Math.max(lastScene, sceneCountInSession) + 1}`;
	}

	/**
	 * Detect the return scene number (S3b -> S4)
	 */
	static getReturnFromFlashbackNumber(editor: Editor, settings?: LonelogSettings): string {
		const content = editor.getValue();
		const cursor = editor.getCursor();
		const lines = content.split("\n");
		const options = settings ? getParserOptions(settings) : undefined;

		let lastSceneMarker = "";
		for (let i = cursor.line; i >= 0; i--) {
			const line = lines[i];
			if (!line) continue;
			const parsedScene = parseSceneHeaderLine(line, options);
			if (parsedScene?.number) {
				lastSceneMarker = parsedScene.number;
				break;
			}
		}

		const flashbackMatch = lastSceneMarker.match(/^S(\d+)([a-z]+)/i);
		if (flashbackMatch && flashbackMatch[1]) {
			const baseNum = parseInt(flashbackMatch[1]);
			return `S${baseNum + 1}`;
		}

		// If not in a flashback, just do standard increment
		return this.getNextSceneNumber(editor, settings);
	}

	/**
	 * Insert scene marker with optional context prompt
	 */
	static insertSceneMarker(
		app: App,
		editor: Editor,
		promptForContext: boolean,
		isReturnFromFlashback: boolean = false,
		settings?: LonelogSettings
	): void {
		const sceneNum =
			settings?.autoIncrementScenes === false
				? "S1"
				: isReturnFromFlashback
					? this.getReturnFromFlashbackNumber(editor, settings)
					: this.getNextSceneNumber(editor, settings);
		const today = new Date().toISOString().split("T")[0] ?? "";
		const rawTemplate =
			settings?.sceneMarkerTemplate && settings.sceneMarkerTemplate.trim().length > 0
				? settings.sceneMarkerTemplate
				: DEFAULT_SETTINGS.sceneMarkerTemplate;

		const insertRendered = (contextValue: string, selectPlaceholder: boolean) => {
			const { text, cursorOffset } = renderTemplateText(rawTemplate, {
				number: sceneNum,
				date: today,
				context: contextValue,
			});
			const cursor = editor.getCursor();
			editor.replaceSelection(text);

			if (cursorOffset) {
				editor.setCursor({
					line: cursor.line + cursorOffset.line,
					ch: cursorOffset.line === 0 ? cursor.ch + cursorOffset.ch : cursorOffset.ch,
				});
				return;
			}

			if (selectPlaceholder) {
				const placeholderIndex = text.indexOf(contextValue);
				if (placeholderIndex !== -1) {
					const before = text.slice(0, placeholderIndex);
					const beforeLines = before.split("\n");
					const lineOffset = beforeLines.length - 1;
					const chStart =
						(beforeLines[beforeLines.length - 1] ?? "").length +
						(lineOffset === 0 ? cursor.ch : 0);
					editor.setSelection(
						{ line: cursor.line + lineOffset, ch: chStart },
						{ line: cursor.line + lineOffset, ch: chStart + contextValue.length }
					);
				}
			}
		};

		if (promptForContext) {
			new SceneContextModal(app, (context) => {
				insertRendered(context, false);
			}).open();
		} else {
			insertRendered("Scene context", true);
		}
	}

	/**
	 * Toggle code block wrapper around selection
	 */
	static toggleCodeBlock(editor: Editor): void {
		const selection = editor.getSelection();

		if (!selection) {
			// No selection, insert empty code block
			const template = "```lonelog\n\n```";
			const cursor = editor.getCursor();
			editor.replaceSelection(template);

			// Position cursor inside block (one line down)
			editor.setCursor({
				line: cursor.line + 1,
				ch: 0,
			});
			return;
		}

		// Check if selection is already wrapped
		const cursor = editor.getCursor("from");
		const cursorTo = editor.getCursor("to");
		const content = editor.getValue();
		const lines = content.split("\n");

		// Check line before selection
		const beforeLine = lines[cursor.line - 1] ?? "";
		// Check line after selection
		const afterLine = lines[cursorTo.line + 1] ?? "";
		const isWrapped =
			beforeLine.trim().startsWith("```") &&
			afterLine.trim() === "```";

		if (isWrapped) {
			// Unwrap: need to manually remove the fence lines
			// This is tricky with just replaceSelection, so we'll replace a larger range

			// Get the full range including fence lines
			const from = { line: cursor.line - 1, ch: 0 };
			const to = {
				line: cursorTo.line + 2,
				ch: 0,
			};

			// Replace with just the selection content
			editor.replaceRange(selection + "\n", from, to);
		} else {
			// Wrap
			const wrapped = "```lonelog\n" + selection + "\n```";
			editor.replaceSelection(wrapped);
		}
	}
}
