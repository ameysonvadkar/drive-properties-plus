import { setupMessaging } from '../background/messaging';
import type { Evt } from '../shared/types';

async function triggerPropertiesOnActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  if (!tab.url?.startsWith('https://drive.google.com/')) {
    await chrome.runtime.openOptionsPage();
    return;
  }

  try {
    const evt: Evt = { type: 'TRIGGER_OPEN_PROPERTIES' };
    await chrome.tabs.sendMessage(tab.id, evt);
  } catch {
    // Content script might not be loaded yet on a pre-existing tab
    await chrome.runtime.openOptionsPage();
  }
}

export default defineBackground(() => {
  setupMessaging();

  chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: 'drive-properties-open',
        title: 'Drive Properties+',
        contexts: ['page', 'selection', 'link'],
        documentUrlPatterns: ['https://drive.google.com/*'],
      });
    });
  });

  chrome.contextMenus.onClicked.addListener((info) => {
    if (info.menuItemId === 'drive-properties-open') {
      void triggerPropertiesOnActiveTab();
    }
  });

  chrome.action.onClicked.addListener(() => {
    void triggerPropertiesOnActiveTab();
  });

  chrome.commands.onCommand.addListener((command) => {
    if (command === 'open-properties') {
      void triggerPropertiesOnActiveTab();
    }
  });
});
