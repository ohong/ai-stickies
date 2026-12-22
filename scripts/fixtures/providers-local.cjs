/* eslint-disable @typescript-eslint/no-require-imports */
// Next dev passes only the last --require to its worker. Keep both interceptors together.
require('./stripe-local.cjs')
require('./runway-local.cjs')
