import { betaEnabled } from './beta'

export const demoEnabled=!betaEnabled&&process.env.NEXT_PUBLIC_ENABLE_DEMO==='true'
export const evaluatorOnly=!betaEnabled&&process.env.NEXT_PUBLIC_EVALUATOR_ONLY==='true'
