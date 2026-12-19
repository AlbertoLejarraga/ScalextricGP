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
            reporter: ['text', 'json-summary', 'lcovonly', 'html'],
            reportOnFailure: true,
            thresholds: {
                statements: 74,
                branches: 59,
                functions: 66,
                lines: 74,
                'src/lib/logic/*.ts': { perFile: true, statements: 90, branches: 90, functions: 90, lines: 90 },
                'src/actions/race.ts': { statements: 100, branches: 95, functions: 100, lines: 100 },
                'src/actions/competition.ts': { statements: 80, branches: 75, functions: 75, lines: 80 },
                'src/actions/{players,profile,storage}.ts': { perFile: true, statements: 100, branches: 90, functions: 100, lines: 100 },
                'src/components/RaceInput.tsx': { statements: 90, branches: 60, functions: 85, lines: 95 },
                'src/app/competition/*/setup/page.tsx': { statements: 85, branches: 75, functions: 80, lines: 85 },
            },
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
