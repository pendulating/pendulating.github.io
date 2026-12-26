module.exports = {
  testEnvironment: 'node',
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  // No ts-jest preset: its own transform pattern also matches .ts files and
  // wins over the one below, which drops these options.
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', {
      // Compile each file on its own; `astro check` does the type checking.
      isolatedModules: true,
      tsconfig: {
        module: 'commonjs',
        target: 'es2022',
        jsx: 'react-jsx',
        esModuleInterop: true,
      }
    }]
  },
  moduleNameMapper: {
    'astro:content': '<rootDir>/src/utils/__mocks__/astroContent.js'
  },
  testPathIgnorePatterns: ['/node_modules/'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js']
}
