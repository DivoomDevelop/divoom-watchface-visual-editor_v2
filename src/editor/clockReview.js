export function isReviewClockId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id >= 60001 && id < 70000;
}

export function deviceClockId(bindings, deviceId) {
  const clockId = Number(bindings?.[deviceId]);
  return Number.isSafeInteger(clockId) && clockId > 0 ? clockId : 0;
}

const STATUS_KEYS = ["private", "waitingUser", "waitingAdmin", "approved", "rejected"];

export function clockReviewStatusKey(status) {
  return Number.isInteger(status) ? STATUS_KEYS[status] || "unknown" : "unknown";
}

export function reviewClocks(data) {
  if (!Array.isArray(data?.ClockList)) return null;
  return data.ClockList.filter((row) => isReviewClockId(row?.ClockId)).map((row) => ({
    ...row,
    ClockId: Number(row.ClockId),
    Name: String(row.Name || row.NameCn || row.NameEn || "").trim(),
    Status: row.Status == null ? null : Number(row.Status)
  }));
}

export function reviewMessages(data) {
  if (!Array.isArray(data?.ReviewList)) return null;
  return data.ReviewList.map((row) => {
    const timestamp = Number(row?.UpdateTime);
    return {
      isUser: row?.IsUser == null ? -1 : Number(row.IsUser),
      text: String(row?.ReviewDesc || "").trim(),
      time: Number.isFinite(timestamp) && timestamp > 0
        ? timestamp * (timestamp < 1e12 ? 1000 : 1)
        : 0
    };
  }).sort((a, b) => b.time - a.time);
}
