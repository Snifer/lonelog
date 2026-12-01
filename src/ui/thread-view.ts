/**
 * Thread Browser Panel
 * Displays all NPCs, locations, threads, and PCs with navigation
 */

import { ItemView, TFile, WorkspaceLeaf } from "obsidian";
import { t } from "../i18n/i18n";
import {
	NotationParser,
	ParsedElements,
	ParsedThread,
	ParsedEntity,
	partitionArchivedEntities,
} from "../utils/parser";
import { getParserOptions, subscribeToSettingsChange } from "../settings";
import type LonelogPlugin from "../main";

export const THREAD_VIEW_TYPE = "lonelog-thread-view";

export class ThreadBrowserView extends ItemView {
	private parsedElements: ParsedElements | null = null;
	private currentFile: TFile | null = null;
	private lastRefreshId: number = 0;
	private plugin?: LonelogPlugin;

	constructor(leaf: WorkspaceLeaf, plugin?: LonelogPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return THREAD_VIEW_TYPE;
	}

	getDisplayText(): string {
		return t("views.thread-title");
	}

	getIcon(): string {
		return "list";
	}

	onOpen(): Promise<void> {
		this.contentEl.empty();
		this.contentEl.addClass("lonelog-thread-container");

		// Listen for active file changes
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () => {
				void this.refresh();
			})
		);

		// Listen for file modifications
		this.registerEvent(
			this.app.vault.on("modify", (file) => {
				if (file === this.currentFile) {
					void this.refresh();
				}
			})
		);

		subscribeToSettingsChange(this, this.plugin, () => {
			void this.refresh();
		});

		void this.refresh();
		return Promise.resolve();
	}

	async refresh(): Promise<void> {
		const refreshId = ++this.lastRefreshId;
		const container = this.contentEl;
		container.empty();

		// Get active file
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile) {
			container.createDiv({
				text: t("views.no-active-file"),
				cls: "lonelog-empty-state",
			});
			return;
		}

		this.currentFile = activeFile;

		// Read and parse file
		const content = await this.app.vault.read(activeFile);

		// If a new refresh has started, don't proceed with this one
		if (refreshId !== this.lastRefreshId) return;

		const options = this.plugin ? getParserOptions(this.plugin.settings) : undefined;
		this.parsedElements = NotationParser.parse(content, options);

		// Render header
		const header = container.createDiv({
			cls: "lonelog-thread-header",
		});
		header.createEl("h4", { text: t("views.story-header") });

		const hideArchived =
			Boolean(this.plugin?.settings.enableNpcArchiving) &&
			this.plugin?.settings.npcArchiveDisplayMode === "hide";
		const { active: activeNpcs, archived: archivedNpcs } = partitionArchivedEntities(
			this.parsedElements.npcs
		);
		const visibleNpcCount = activeNpcs.length + (hideArchived ? 0 : archivedNpcs.length);

		const totalCount =
			visibleNpcCount +
			this.parsedElements.locations.size +
			this.parsedElements.threads.size +
			this.parsedElements.pcs.size;

		header.createSpan({
			text: `${totalCount} ${t("views.items")}`,
			cls: "lonelog-count",
		});

		// Check if empty
		if (totalCount === 0) {
			container.createDiv({
				text: t("views.no-story"),
				cls: "lonelog-empty-state",
			});
			return;
		}

		// Render each category
		if (this.parsedElements.pcs.size > 0) {
			this.renderPCSection(container, this.parsedElements.pcs);
		}

		if (visibleNpcCount > 0) {
			this.renderNPCSection(container, this.parsedElements.npcs, hideArchived);
		}

		if (this.parsedElements.locations.size > 0) {
			this.renderLocationSection(
				container,
				this.parsedElements.locations
			);
		}

		if (this.parsedElements.threads.size > 0) {
			this.renderThreadSection(container, this.parsedElements.threads);
		}

		// Phase 4: Tags navigation
		this.renderTagSection(container, this.parsedElements);
	}

	private renderPCSection(
		container: HTMLElement,
		pcs: Map<string, ParsedEntity>
	): void {
		const section = container.createDiv({
			cls: "lonelog-thread-section",
		});

		const sectionHeader = section.createDiv({
			cls: "lonelog-thread-section-header",
		});
		sectionHeader.createEl("h5", { text: t("views.pcs") });
		sectionHeader.createSpan({
			text: `${pcs.size}`,
			cls: "lonelog-section-count",
		});

		const list = section.createDiv({ cls: "lonelog-thread-list" });

		Array.from(pcs.values())
			.sort((a, b) => a.name.localeCompare(b.name))
			.forEach((pc) => {
				this.renderEntityItem(list, pc.name, pc.tags, pc.mentions);
			});
	}

	private renderNPCSection(
		container: HTMLElement,
		npcs: Map<string, ParsedEntity>,
		hideArchived = false
	): void {
		const { active, archived } = partitionArchivedEntities(npcs);
		const showArchived = archived.length > 0 && !hideArchived;
		if (active.length === 0 && !showArchived) return;

		const section = container.createDiv({
			cls: "lonelog-thread-section",
		});

		const sectionHeader = section.createDiv({
			cls: "lonelog-thread-section-header",
		});
		sectionHeader.createEl("h5", { text: t("views.npcs") });
		sectionHeader.createSpan({
			text: `${active.length}`,
			cls: "lonelog-section-count",
		});

		if (active.length > 0) {
			const list = section.createDiv({ cls: "lonelog-thread-list" });
			active
				.sort((a, b) => a.name.localeCompare(b.name))
				.forEach((npc) => {
					this.renderEntityItem(list, npc.name, npc.tags, npc.mentions);
				});
		} else {
			section.createDiv({ text: t("views.no-active-npcs"), cls: "lonelog-empty-state" });
		}

		if (showArchived) {
			const details = section.createEl("details", { cls: "ll-archived-details" });
			details.createEl("summary", {
				text: `${t("views.archived-npcs")} (${archived.length})`,
				cls: "ll-archived-summary",
			});
			const archivedList = details.createDiv({ cls: "lonelog-thread-list" });
			archived
				.sort((a, b) => a.name.localeCompare(b.name))
				.forEach((npc) => {
					this.renderEntityItem(archivedList, npc.name, npc.tags, npc.mentions, true);
				});
		}
	}

	private renderLocationSection(
		container: HTMLElement,
		locations: Map<string, ParsedEntity>
	): void {
		const section = container.createDiv({
			cls: "lonelog-thread-section",
		});

		const sectionHeader = section.createDiv({
			cls: "lonelog-thread-section-header",
		});
		sectionHeader.createEl("h5", { text: t("views.locations") });
		sectionHeader.createSpan({
			text: `${locations.size}`,
			cls: "lonelog-section-count",
		});

		const list = section.createDiv({ cls: "lonelog-thread-list" });

		Array.from(locations.values())
			.sort((a, b) => a.name.localeCompare(b.name))
			.forEach((location) => {
				this.renderEntityItem(
					list,
					location.name,
					location.tags,
					location.mentions
				);
			});
	}

	private renderThreadSection(
		container: HTMLElement,
		threads: Map<string, ParsedThread>
	): void {
		const section = container.createDiv({
			cls: "lonelog-thread-section",
		});

		const sectionHeader = section.createDiv({
			cls: "lonelog-thread-section-header",
		});
		sectionHeader.createEl("h5", { text: t("views.threads") });
		sectionHeader.createSpan({
			text: `${threads.size}`,
			cls: "lonelog-section-count",
		});

		const list = section.createDiv({ cls: "lonelog-thread-list" });

		Array.from(threads.values())
			.sort((a, b) => a.name.localeCompare(b.name))
			.forEach((thread) => {
				this.renderThreadItem(
					list,
					thread.name,
					thread.state,
					thread.mentions
				);
			});
	}

	private renderEntityItem(
		container: HTMLElement,
		name: string,
		tags: string[],
		mentions: number[],
		isArchived = false
	): void {
		const item = container.createDiv({
			cls: isArchived ? "lonelog-thread-item is-archived" : "lonelog-thread-item",
		});

		const nameRow = item.createDiv({
			cls: "lonelog-thread-item-name-row",
		});

		const nameBtn = nameRow.createEl("button", {
			text: name,
			cls: "lonelog-thread-item-name",
		});
		nameBtn.addEventListener("click", () => {
			if (mentions[0] !== undefined) {
				this.jumpToLine(mentions[0]);
			}
		});

		nameRow.createSpan({
			text: `×${mentions.length}`,
			cls: "lonelog-mention-count",
		});

		if (tags.length > 0) {
			const tagsEl = item.createDiv({
				cls: "lonelog-thread-item-tags",
			});
			tagsEl.setText(tags.join(" | "));
		}

		// Mention navigation
		if (mentions.length > 1) {
			const mentionsNav = item.createDiv({
				cls: "lonelog-mentions-nav",
			});
			mentions.forEach((line, index) => {
				const mentionBtn = mentionsNav.createEl("button", {
					text: `${index + 1}`,
					cls: "lonelog-mention-btn",
				});
				mentionBtn.addEventListener("click", () => {
					this.jumpToLine(line);
				});
			});
		}
	}

	private renderTagSection(
		container: HTMLElement,
		elements: ParsedElements
	): void {
		const tagMap = new Map<string, Array<{ name: string; type: string }>>();

		const addTags = (tags: string[], name: string, type: string) => {
			tags.forEach((tag) => {
				if (!tagMap.has(tag)) tagMap.set(tag, []);
				const exists = tagMap.get(tag)!.some(e => e.name === name);
				if (!exists) {
					tagMap.get(tag)!.push({ name, type });
				}
			});
		};

		const hideArchived =
			Boolean(this.plugin?.settings.enableNpcArchiving) &&
			this.plugin?.settings.npcArchiveDisplayMode === "hide";
		elements.npcs.forEach((val, key) => {
			if (hideArchived && val.archived) return;
			addTags(val.tags, key, "npc");
		});
		elements.locations.forEach((val, key) => addTags(val.tags, key, "location"));
		elements.pcs.forEach((val, key) => addTags(val.tags, key, "pc"));

		if (tagMap.size === 0) return;

		const section = container.createDiv({
			cls: "lonelog-thread-section",
		});

		const sectionHeader = section.createDiv({
			cls: "lonelog-thread-section-header",
		});
		sectionHeader.createEl("h5", { text: t("views.tags") });
		sectionHeader.createSpan({
			text: `${tagMap.size}`,
			cls: "lonelog-section-count",
		});

		const tagCloud = section.createDiv({ cls: "lonelog-tag-cloud" });

		Array.from(tagMap.keys())
			.sort((a, b) => a.localeCompare(b))
			.forEach((tagName) => {
				const tagContainer = tagCloud.createDiv({
					cls: "lonelog-tag-group",
				});
				tagContainer.createSpan({
					text: tagName,
					cls: "lonelog-tag-badge",
				});

				const entities = tagMap.get(tagName)!;
				const entityList = tagContainer.createDiv({
					cls: "lonelog-tag-entities",
				});
				entities.forEach((entity) => {
					const entityBtn = entityList.createEl("button", {
						text: entity.name,
						cls: `lonelog-tag-entity-btn lonelog-entity-${entity.type}`,
					});
					entityBtn.onclick = () => {
						let mentions: number[] = [];
						if (entity.type === "npc")
							mentions = elements.npcs.get(entity.name)?.mentions || [];
						else if (entity.type === "location")
							mentions =
								elements.locations.get(entity.name)?.mentions || [];
						else if (entity.type === "pc")
							mentions = elements.pcs.get(entity.name)?.mentions || [];

						if (mentions.length > 0) {
							this.jumpToLine(mentions[0]!);
						}
					};
				});
			});
	}

	private renderThreadItem(
		container: HTMLElement,
		name: string,
		state: string,
		mentions: number[]
	): void {
		const item = container.createDiv({
			cls: "lonelog-thread-item",
		});

		const nameRow = item.createDiv({
			cls: "lonelog-thread-item-name-row",
		});

		const nameBtn = nameRow.createEl("button", {
			text: name,
			cls: "lonelog-thread-item-name",
		});
		nameBtn.addEventListener("click", () => {
			if (mentions[0] !== undefined) {
				this.jumpToLine(mentions[0]);
			}
		});

		nameRow.createSpan({
			text: state,
			cls: `lonelog-thread-state lonelog-thread-state-${state.toLowerCase()}`,
		});

		// Mention navigation
		if (mentions.length > 1) {
			const mentionsNav = item.createDiv({
				cls: "lonelog-mentions-nav",
			});
			mentions.forEach((line, index) => {
				const mentionBtn = mentionsNav.createEl("button", {
					text: `${index + 1}`,
					cls: "lonelog-mention-btn",
				});
				mentionBtn.addEventListener("click", () => {
					this.jumpToLine(line);
				});
			});
		}
	}

	private jumpToLine(line: number): void {
		if (!this.currentFile) return;

		const leaf = this.app.workspace.getLeaf(false);
		void leaf.openFile(this.currentFile).then(() => {
			const editor = this.app.workspace.activeEditor?.editor;
			if (editor) {
				editor.setCursor({ line, ch: 0 });
				editor.scrollIntoView(
					{ from: { line, ch: 0 }, to: { line, ch: 0 } },
					true
				);
			}
		});
	}

	async onClose(): Promise<void> {
		// Cleanup
	}
}
