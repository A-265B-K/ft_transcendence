import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
    plugins: [react(), tailwindcss()],

    server: {
        allowedHosts: true,

        proxy: {
            '/api': {
                target: 'https://backend:3000',
                changeOrigin: true
            },

            '/verify-email': {
                target: 'https://backend:3000',
                changeOrigin: true
            },

            '/setup-2fa': {
                target: 'https://backend:3000',
                changeOrigin: true
            }
        }
    }
});
