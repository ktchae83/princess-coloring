import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // 아이들이 자주 쓰는 구형 아이패드(iPadOS 14~16)·구형 갤럭시 브라우저까지 문법 호환
    target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
  },
  server: {
    host: true,
    port: 5173,
  },
});
