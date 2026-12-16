/** @type {import('ts-jest/dist/types').InitialOptionsTsJest} */
// Plain-node jest run for the UI model layer (pure TS, no DOM needed).
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/app/**/*.test.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: { esModuleInterop: true, types: ['jest'] } }],
  },
};
