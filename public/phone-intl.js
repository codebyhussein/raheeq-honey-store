/* أرقام الموبايل في المتصفح: نفس منطق lib/phone.js بالظبط (مصري/سعودي بأي صيغة). */
(function (global) {
  "use strict";
  const AR = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

function digitsOf(v) {
  return String(v == null ? "" : v).replace(/[٠-٩۰-۹]/g, d => AR[d]).replace(/[^0-9]/g, "");
}

// بيرجع الصيغة الموحّدة: +20xxxxxxxxxx أو +966xxxxxxxxx أو +أي دولة، ولو مش مفهوم بيرجع الأرقام زي ما هي.
function normalizePhone(v) {
  const raw = String(v == null ? "" : v).trim();
  const plus = raw.charAt(0) === "+";
  let d = digitsOf(raw);
  if (!d) return "";
  let m;
  if ((m = d.match(/^(?:0020|20)?(1[0125][0-9]{8})$/))) return "+20" + m[1];
  if ((m = d.match(/^0(1[0125][0-9]{8})$/))) return "+20" + m[1];
  if ((m = d.match(/^(?:00966|966)?(5[0-9]{8})$/))) return "+966" + m[1];
  if ((m = d.match(/^0(5[0-9]{8})$/))) return "+966" + m[1];
  if (d.slice(0, 2) === "00") return "+" + d.slice(2);
  return (plus ? "+" : "") + d;
}

// ٧ لـ ١٥ رقم بعد التوحيد — أي دولة، مش مصر والسعودية بس.
function validPhone(v) {
  const d = digitsOf(normalizePhone(v));
  return d.length >= 7 && d.length <= 15;
}

// كود الدولة والرقم المحلي، للعرض في الفورم
function splitPhone(v) {
  const n = normalizePhone(v);
  if (n.slice(0, 3) === "+20") return { dial: "20", local: n.slice(3) };
  if (n.slice(0, 4) === "+966") return { dial: "966", local: n.slice(4) };
  return { dial: "", local: n.replace(/^\+/, "") };
}

  var api = { normalizePhone: normalizePhone, validPhone: validPhone, splitPhone: splitPhone, digitsOf: digitsOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.RKPhoneIntl = api;
})(typeof window !== "undefined" ? window : globalThis);

