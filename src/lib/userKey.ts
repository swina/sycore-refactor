import { auth } from '@/lib/auth'
import { WORK_UID } from '@/lib/work-uid'

/** Work data: the computer's, the same with or without a profile (open-access D1). */
export const deviceKey = (key: string) => `${WORK_UID}_${key}`
/** Former name of deviceKey (the work data used to be per profile): kept so the 400+ call sites read the same. */
export const userKey = deviceKey
/** Personal data (AI keys / config / prompts): the logged-in profile's, the guest's otherwise. Read at use time. */
export const personalKey = (key: string) => `${auth.currentUser?.uid ?? WORK_UID}_${key}`
