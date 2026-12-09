/**
 * Copies text to the clipboard from the sidebar webview. Uses the async Clipboard API and
 * falls back to a hidden textarea + `execCommand('copy')` when WebKit refuses it.
 */
export function copyTextToClipboard(text: string): Promise<void> {
  const copyWithTextarea = () => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  };
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).catch(copyWithTextarea);
  }
  copyWithTextarea();
  return Promise.resolve();
}
