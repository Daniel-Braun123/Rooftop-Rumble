// Only this isolated capture server uses the archived arena.
import { mapIds } from '../src/game/maps.ts'
mapIds.splice(0, mapIds.length, 'parkdeck')
