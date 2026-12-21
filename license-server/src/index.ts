import { handle } from './handler'
import { D1Store } from './store'
import type { Env } from './types'

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    return handle(req, env, new D1Store(env.DB))
  },
}
