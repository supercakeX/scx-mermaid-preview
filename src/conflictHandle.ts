import * as vscode from "vscode";

export const MERMAID_CHART_EXTENSION_ID = "MermaidChart.vscode-mermaid-chart";
export const THIS_EXTENSION_ID = "supercakeX.scx-mermaid-preview";
export const IS_ACTIVE_CONTEXT_KEY = "scxMermaidPreview:isActive";

/**
 * SCX fork policy: this extension always owns its own UI.
 *
 * Upstream hands all menus and commands over to the official Mermaid Chart
 * extension when that extension is installed and signed in, which made this
 * fork's icon and commands disappear. This fork has its own extension id,
 * commands, views and context keys, so it stays active alongside the official
 * extensions and never depends on their sign-in state.
 */
export async function shouldPreviewOwnUi(): Promise<boolean> {
  return true;
}

/** Updates the fork's context key for sidebar/menus/command visibility. */
export async function syncPreviewActiveContext(): Promise<boolean> {
  await vscode.commands.executeCommand("setContext", IS_ACTIVE_CONTEXT_KEY, true);
  return true;
}

export function shouldPreviewHandleMarkdownPreview(): boolean {
  return true;
}

/**
 * Kept as a no-op so the fork never activates or observes the official
 * Mermaid Chart extension. Its sign-in state must not affect this extension.
 */
export function bindChartSignInListener(
  _context: vscode.ExtensionContext,
  _onChange: () => void | Promise<void>,
): Promise<void> {
  return Promise.resolve();
}
