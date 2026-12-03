import { cronJobs } from "convex/server"

import { internal } from "./_generated/api"

const crons = cronJobs()

crons.daily("automatic backups", { hourUTC: 2, minuteUTC: 0 }, internal.backups.runDaily, {})
crons.daily("purge expired trash", { hourUTC: 3, minuteUTC: 0 }, internal.templates.purgeExpiredTrash, {})

export default crons
