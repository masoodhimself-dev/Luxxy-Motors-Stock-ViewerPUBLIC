import path from 'node:path';
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';

export default mergeConfig(base, defineConfig({
  define: { 'import.meta.env.VITE_ABAZA_TEST_SITE': JSON.stringify('true') },
  build: { outDir: path.resolve(import.meta.dirname, 'dist/abaza-test/public') },
  plugins: [{
    name: 'abaza-test-showroom',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace('/src/main.tsx', '/src/abaza-test-site.tsx')
          .replace(/<title>.*?<\/title>/, '<title>Multi Choice Motors | Abaza test showroom</title>')
          .replace(/<meta[^>]+(?:property|name)="(?:og:|twitter:|description)[^>]+>/g, '')
          .replace('</head>', '<meta name="robots" content="noindex, nofollow, noarchive"><meta data-page-meta name="luxxy-canonical-origin" content="https://multichoicemotors.co.uk"></head>');
      },
    },
  }],
}));
