import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

import path from 'path';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  cacheDir: '../tmp_home/vite_cache',
  resolve: {
    alias: {
      'react-globe.gl': path.resolve(__dirname, '../tmp_home/pkg/node_modules/react-globe.gl'),
      'three': path.resolve(__dirname, '../tmp_home/pkg/node_modules/three')
    }
  }
})
