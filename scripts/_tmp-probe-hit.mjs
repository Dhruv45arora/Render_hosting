const res = await fetch("https://aroracars.com/api/analytics/hit", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ wa: true, path: "/audit-probe", session: "auditprobe123456" }),
});
const text = await res.text();
console.log(JSON.stringify({ status: res.status, body: text.slice(0, 300) }));
