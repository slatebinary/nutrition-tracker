export const BACKUP_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function resolveBackupReminderPolicy({hasData,firstDataAt,lastBackupAt,nowMs=Date.now(),reminderMs=BACKUP_MAX_AGE_MS}) {
  const empty={due:false,baseMs:null,nextAtMs:null,token:null};
  if(!hasData||!Number.isFinite(nowMs)||!Number.isFinite(reminderMs)||reminderMs<0)return empty;
  const timestamp=value=>{
    if(value==null||value==="")return null;
    const parsed=typeof value==="number"?value:Date.parse(value);
    return Number.isFinite(parsed)?parsed:null;
  };
  const firstMs=timestamp(firstDataAt),lastMs=timestamp(lastBackupAt);
  const baseMs=firstMs==null?lastMs:lastMs==null?firstMs:Math.max(firstMs,lastMs);
  if(baseMs==null)return empty;
  const nextAtMs=baseMs+reminderMs;
  if(!Number.isFinite(nextAtMs))return empty;
  const due=nowMs>=nextAtMs;
  return {due,baseMs,nextAtMs,token:due?new Date(baseMs).toISOString():null};
}

export function backupIsFresh(lastExportAt, now = Date.now(), maxAgeMs = BACKUP_MAX_AGE_MS) {
  if (lastExportAt == null || lastExportAt === "") return false;
  const timestamp = typeof lastExportAt === "number" ? lastExportAt : Date.parse(lastExportAt);
  return Number.isFinite(timestamp) && timestamp <= now && now - timestamp < maxAgeMs;
}

function atLocalTime(date, time) {
  const [hour, minute] = String(time || "10:00").split(":").map(Number);
  const result = new Date(date);
  result.setHours(hour, minute, 0, 0);
  return result;
}

export function mostRecentScheduledOccurrence(now = new Date(), weekday = 6, time = "10:00") {
  const result = new Date(now);
  result.setDate(result.getDate() - ((result.getDay() - weekday + 7) % 7));
  const due = atLocalTime(result, time);
  if (due > now) due.setDate(due.getDate() - 7);
  return due;
}

export function nextScheduledOccurrence(now = new Date(), weekday = 6, time = "10:00") {
  const result = new Date(now);
  result.setDate(result.getDate() + ((weekday - result.getDay() + 7) % 7));
  const next = atLocalTime(result, time);
  if (next <= now) next.setDate(next.getDate() + 7);
  return next;
}

export function mostRecentDailyOccurrence(now = new Date(), time = "20:00") {
  const [hour, minute] = String(time || "20:00").split(":").map(Number);
  const due = new Date(now);
  due.setHours(hour, minute, 0, 0);
  if (due > now) due.setDate(due.getDate() - 1);
  return due;
}
