import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
    envDir: false,
    plugins: [react()],
    resolve: {
        tsconfigPaths: true,
    },
    test: {
        coverage: {
            provider: 'v8',
            include: ['src/**/*.{js,jsx,ts,tsx}'],
            exclude: ['src/**/*.d.ts', 'src/types/**', 'src/lib/pairing_solver.ts'],
        },
        projects: [
            {
                test: {
                    name: 'node',
                    environment: 'node',
                    include: ['tests/node/**/*.test.{ts,tsx}'],
                },
            },
            {
                test: {
                    name: 'dom',
                    environment: 'jsdom',
                    environmentOptions: { jsdom: { url: 'https://example.test/' } },
                    include: ['tests/dom/**/*.test.{ts,tsx}'],
                    setupFiles: ['tests/setup-dom.ts'],
                },
            },
        ],
    },
})
