import { mapIds } from '../src/game/maps.ts'
// Test-only seed. The control suite defaults to the original roof.
const index = Math.max(0, mapIds.indexOf(process.env.TEST_MAP))
Math.random = () => index / mapIds.length
