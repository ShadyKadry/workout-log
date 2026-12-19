// Copy to the clipboard, with a fallback for browsers that block it.

import { toast } from '../ui.js';

export async function copyText(text, fallbackEl = null) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (fallbackEl) {
      fallbackEl.focus();
      fallbackEl.select();
      if (document.execCommand?.('copy')) return true;
    }
    toast('Couldn’t copy automatically: select the text and copy it.');
    return false;
  }
}
