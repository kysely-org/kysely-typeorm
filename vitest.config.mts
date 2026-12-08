import { defineConfig } from 'vitest/config'

export default defineConfig({
	resolve: {
		alias:
			process.env.TYPEORM_VERSION === 'lowest'
				? [{ find: /^typeorm(?=\/|$)/, replacement: 'typeorm-lowest' }]
				: [],
	},
	test: {
		allowOnly: false,
		typecheck: {
			enabled: true,
			ignoreSourceErrors: true,
		},
	},
})
