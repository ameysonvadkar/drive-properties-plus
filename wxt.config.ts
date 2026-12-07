import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

export default defineConfig({
  srcDir: 'src',
  outDir: 'dist',
  vite: () => ({
    plugins: [preact()],
  }),
  manifest: {
    name: 'Drive Properties+',
    version: '0.1.0',
    description:
      'See recursive folder size, item counts, type breakdown, and full properties for any file or folder in Google Drive.',
    minimum_chrome_version: '114',
    permissions: ['identity', 'storage', 'contextMenus'],
    host_permissions: [
      'https://drive.google.com/*',
      'https://www.googleapis.com/*',
      'https://accounts.google.com/*',
    ],
    action: {
      default_title: 'Drive Properties+',
    },
    commands: {
      'open-properties': {
        suggested_key: {
          default: 'Alt+I',
        },
        description: 'Open Properties for selected item',
      },
    },
    icons: {
      '16': 'icons/16.png',
      '48': 'icons/48.png',
      '128': 'icons/128.png',
    },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'",
    },
  },
});
